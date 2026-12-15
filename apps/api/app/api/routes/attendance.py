
"""Attendance routes."""
import logging
import httpx
from typing import Optional, List
from datetime import datetime, timezone

from fastapi import APIRouter, Header, HTTPException, status, Depends, UploadFile, File, Form
from pydantic import BaseModel, Field

from app.core.supabase import get_supabase_admin_client
from app.core.config import get_settings
from app.core.security import verify_token
# Import face extraction from face.py
from app.api.routes.face import extract_face_encoding

router = APIRouter()
logger = logging.getLogger("attenon-api.attendance")
settings = get_settings()
MAX_ATTENDANCE_IMAGE_BYTES = 8 * 1024 * 1024


def require_role(supabase, user_id: str, expected_role: str) -> None:
    if not user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    profile = supabase.table("profiles").select("role").eq(
        "id", user_id
    ).limit(1).execute()
    if not profile.data or profile.data[0].get("role") != expected_role:
        raise HTTPException(status_code=403, detail="This action is not available for your role")


def require_open_session(session: dict) -> None:
    if not session.get("is_active"):
        raise HTTPException(status_code=400, detail="Session is closed")
    try:
        expiry = datetime.fromisoformat(session["expires_at"].replace("Z", "+00:00"))
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
    except (KeyError, TypeError, ValueError, AttributeError):
        raise HTTPException(status_code=400, detail="Session expiry is unavailable")
    if datetime.now(timezone.utc) >= expiry:
        raise HTTPException(status_code=400, detail="Session expired")


class StartSessionRequest(BaseModel):
    class_id: str
    duration_minutes: int = Field(ge=1, le=240)

class StartSessionResponse(BaseModel):
    success: bool
    session_id: str
    message: str

class MarkAttendanceResponse(BaseModel):
    success: bool
    status: str
    message: str

async def send_expo_notifications(tokens: List[str], title: str, body: str, data: dict = None):
    """Send push notifications via Expo API."""
    if not tokens:
        return

    logger.info(f"Sending push notifications to {len(tokens)} devices...")
    
    messages = []
    for token in tokens:
        if not token.startswith("ExponentPushToken["):
            continue
            
        message = {
            "to": token,
            "sound": "default",
            "title": title,
            "body": body,
            "data": data or {},
            "channelId": "attendance-channel", # Setup channel on client
        }
        messages.append(message)
    
    if not messages:
        return

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                "https://exp.host/--/api/v2/push/send",
                json=messages,
                headers={
                    "Accept": "application/json",
                    "Accept-encoding": "gzip, deflate",
                    "Content-Type": "application/json",
                }
            )
            response.raise_for_status()

    except Exception as e:
        logger.exception(f"Failed to send notifications: {e}")

@router.post("/start-session", response_model=StartSessionResponse)
async def start_session(
    request: StartSessionRequest,
    authorization: str = Header(None)
):
    """
    Start an automatic attendance session.
    Instructor only.
    """
    # 1. Auth Check
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    
    token = authorization.split(" ")[1]
    payload = verify_token(token)
    user_id = payload.get("sub")
    supabase = get_supabase_admin_client()
    require_role(supabase, user_id, "instructor")
    assigned_class = supabase.table("classes").select("id").eq(
        "id", request.class_id
    ).eq("instructor_id", user_id).limit(1).execute()
    if not assigned_class.data:
        raise HTTPException(status_code=403, detail="You cannot start attendance for this class")

    # Calculate expiry (DB trigger handles this, but we can also pass it if we want explicit control)
    # Let's rely on the DB trigger we created for consistency
    
    try:
        session_data = {
            "class_id": request.class_id,
            "instructor_id": user_id,
            "duration_minutes": request.duration_minutes,
            "is_active": True,
            "started_at": datetime.now(timezone.utc).isoformat()
            # expires_at is auto-calculated by DB trigger
        }
        
        result = supabase.table("attendance_sessions").insert(session_data).execute()
        
        if not result.data:
             raise HTTPException(status_code=500, detail="Failed to create session")
             
        session = result.data[0]
        session_id = session.get("id")
        
        logger.info(f"Session started: {session_id} for class {request.class_id}")
        
        # 3. Notify Students
        # Fetch Class Info
        class_info = supabase.table("classes").select("title, course_code").eq("id", request.class_id).single().execute()
        course_name = class_info.data.get("course_code", "Class")
        
        # Fetch Enrolled Students with Push Tokens
        # We need a join: enrollments -> profiles.push_token
        # Supabase-py join syntax can be tricky. Let's do two steps or RPC if needed.
        # Simple approach: Get student_ids from enrollments, then get tokens from profiles.
        
        enrollments = supabase.table("enrollments").select("student_id").eq("class_id", request.class_id).execute()
        student_ids = [e['student_id'] for e in enrollments.data]
        
        if student_ids:
            profiles = supabase.table("profiles").select("push_token").in_("id", student_ids).not_.is_("push_token", "null").execute()
            tokens = [p['push_token'] for p in profiles.data if p.get('push_token')]
            
            if tokens:
                await send_expo_notifications(
                    tokens=tokens,
                    title="Attendance Started!",
                    body=f"Tap to mark attendance for {course_name}. You have {request.duration_minutes} minutes.",
                    data={"screen": "FaceAttendance", "sessionId": session_id, "classId": request.class_id}
                )
        
        return StartSessionResponse(
            success=True,
            session_id=session_id,
            message="Session started and notifications sent."
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Failed to start attendance session")
        raise HTTPException(status_code=500, detail="Could not start attendance") from e

@router.post("/mark-attendance-self", response_model=MarkAttendanceResponse)
async def mark_attendance_self(
    file: UploadFile = File(...),
    session_id: str = Form(...),
    authorization: str = Header(None)
):
    """
    Student marks their own attendance.
    Requires 1:1 Face Verification.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")

    payload = verify_token(authorization.split(" ", 1)[1])
    user_id = payload.get("sub")
    supabase = get_supabase_admin_client()
    require_role(supabase, user_id, "student")

    result = supabase.table("attendance_sessions").select("*").eq(
        "id", session_id
    ).limit(1).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Session not found")
    sess = result.data[0]
    require_open_session(sess)

    enrollment = supabase.table("enrollments").select("student_id").eq(
        "class_id", sess["class_id"]
    ).eq("student_id", user_id).limit(1).execute()
    if not enrollment.data:
        raise HTTPException(status_code=403, detail="You are not enrolled in this class")

    existing = supabase.table("attendance_logs").select("status").eq(
        "session_id", session_id
    ).eq("student_id", user_id).limit(1).execute()
    if existing.data:
        recorded_status = existing.data[0].get("status")
        if recorded_status in ("present", "late"):
            return MarkAttendanceResponse(
                success=True, status=recorded_status, message="Attendance already recorded"
            )
        raise HTTPException(status_code=409, detail="An attendance record already exists")

    # 4. Extract Face
    image_data = await file.read(MAX_ATTENDANCE_IMAGE_BYTES + 1)
    if not image_data:
        raise HTTPException(status_code=400, detail="No image received")
    if len(image_data) > MAX_ATTENDANCE_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Attendance image is too large")
    import asyncio
    loop = asyncio.get_running_loop()
    live_embedding = await loop.run_in_executor(None, extract_face_encoding, image_data)
    
    if not live_embedding:
        raise HTTPException(status_code=400, detail="No face detected. Please try again.")

    # 5. Check if user has registered face
    profile = supabase.table("profiles").select("is_face_registered, face_encoding").eq("id", user_id).single().execute()
    
    if not profile.data:
        logger.error(f"Profile not found for user {user_id}")
        raise HTTPException(status_code=404, detail="User profile not found")
    
    if not profile.data.get("is_face_registered"):
        logger.warning(f"User {user_id} has not registered their face")
        raise HTTPException(status_code=400, detail="Please register your face first in Settings")
    
    if not profile.data.get("face_encoding"):
        logger.error(f"User {user_id} marked as registered but no face_encoding found")
        raise HTTPException(status_code=500, detail="Face data not found. Please re-register your face")
    
    # 6. Verify the enrolled student's identity
    # Call the secure SQL function we created
    try:
        logger.info(f"=== Starting Face Verification ===")


        logger.info(f"Threshold: {settings.FACE_MATCH_THRESHOLD}")
        
        # Pass the embedding as a list directly - Supabase Python client handles the conversion
        rpc_params = {
            "user_id": str(user_id),
            "query_embedding": live_embedding,  # Pass as list, not string
            "match_threshold": float(settings.FACE_MATCH_THRESHOLD)
        }
        
        logger.info(f"Calling RPC verify_face_match...")
        match_result = supabase.rpc("verify_face_match", rpc_params).execute()

        
        # Check if there was an error in the response
        if hasattr(match_result, 'error') and match_result.error:
            logger.error(f"RPC Error: {match_result.error}")
            raise HTTPException(status_code=500, detail="Verification temporarily unavailable")
        
        is_match = match_result.data

        
        if is_match is not True:
             logger.warning(f"Face verification FAILED - similarity below threshold {settings.FACE_MATCH_THRESHOLD}")
             raise HTTPException(status_code=403, detail="Face verification failed. Face does not match profile.")
             
        # Recheck the session after inference, before saving attendance.
        latest = supabase.table("attendance_sessions").select("*").eq(
            "id", session_id
        ).limit(1).execute()
        if not latest.data:
            raise HTTPException(status_code=404, detail="Session not found")
        require_open_session(latest.data[0])

        # 7. Mark Attendance
        logger.info(f"✅ Face verified successfully! Marking attendance...")
        log = {
            "class_id": sess.get("class_id"),
            "student_id": user_id,
            "session_id": session_id,
            "status": "present",
            "confidence": 0.99, # We verified it
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
        insert_result = supabase.table("attendance_logs").insert(log).execute()

        
        logger.info(f"✅ Attendance marked successfully for user {user_id}")
        return MarkAttendanceResponse(
            success=True, 
            status="present", 
            message="Attendance marked successfully"
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"❌ Verification error: {type(e).__name__}: {str(e)}")
        raise HTTPException(status_code=500, detail="Could not verify attendance") from e

@router.get("/")
async def list_attendance():
    """List attendance records."""
    return {"message": "List attendance endpoint"}

"""Shared attendance authorization checks."""
from datetime import datetime, timezone

from fastapi import HTTPException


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

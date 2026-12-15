// Face Recognition API service
// Communicates with the Python FastAPI backend for face processing
import { API_CONFIG } from '../lib/config';
import { getAccessToken } from './session';

interface FaceEncodingResponse {
    success: boolean;
    error?: string;
    message?: string;
}

/** Why verification failed — drives UI copy and which CTA to show. */
export type FaceVerifyFailureKind =
    | 'no_face'
    | 'no_match'
    | 'low_confidence'
    | 'system'
    | 'network'
    | 'auth';

export interface FaceMatchResponse {
    success: boolean;
    match: boolean;
    user_id?: string;
    email?: string;
    full_name?: string;
    reg_number?: string;
    confidence?: number;
    /** Human-readable explanation for the student. */
    error?: string;
    message?: string;
    failureKind?: FaceVerifyFailureKind;
}

function detailToString(detail: unknown): string {
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
        return detail
            .map((d) => (typeof d === 'object' && d && 'msg' in d ? String((d as { msg: unknown }).msg) : String(d)))
            .join(' ');
    }
    if (detail && typeof detail === 'object') return JSON.stringify(detail);
    return '';
}

function classifyVerifyFailure(message: string, httpStatus?: number): FaceVerifyFailureKind {
    const m = message.toLowerCase();
    if (httpStatus === 401 || m.includes('authentication') || m.includes('log in')) return 'auth';
    if (m.includes('no face detected') || m.includes('face is clearly visible')) return 'no_face';
    if (
        m.includes('not recognized') ||
        m.includes("doesn't match") ||
        m.includes('does not match') ||
        m.includes('no matching face') ||
        m.includes('invalid image')
    ) {
        return 'no_match';
    }
    if (httpStatus && httpStatus >= 500) return 'system';
    if (m.includes('unavailable') || m.includes('service') || m.includes('timeout')) return 'system';
    if (m.includes('network') || m.includes('connection')) return 'network';
    return 'system';
}

// Register a face by sending an image to the Python API.
export async function registerFace(imageUri: string, userId: string): Promise<FaceEncodingResponse> {
    try {
        const formData = new FormData();

        formData.append('file', {
            uri: imageUri,
            type: 'image/jpeg',
            name: 'face.jpg',
        } as any);
        formData.append('user_id', userId);

        console.log(`[Face API] Sending request to ${API_CONFIG.FACE_API_URL}/register-face`);

        const token = await getAccessToken();
        if (!token) {
            return {
                success: false,
                error: 'Authentication required. Please log in again.',
            };
        }

        const apiResponse = await fetch(`${API_CONFIG.FACE_API_URL}/register-face`, {
            method: 'POST',
            body: formData,
            headers: {
                'ngrok-skip-browser-warning': 'true',
                Authorization: `Bearer ${token}`,
            },
            cache: 'no-cache',
        });

        console.log(`[Face API] Response status: ${apiResponse.status}`);
        const data = await apiResponse.json();
        console.log(`[Face API] Response data:`, data);

        if (!apiResponse.ok) {
            return {
                success: false,
                error: detailToString(data.detail) || 'Failed to register face',
            };
        }

        return {
            success: true,
            message: data.message,
        };
    } catch (error) {
        console.error('Face registration error:', error);
        return {
            success: false,
            error: 'Network error. Please check your connection.',
        };
    }
}

// Verify a face by sending an image to the Python API.
export async function verifyFace(imageUri: string, classId?: string): Promise<FaceMatchResponse> {
    try {
        console.log(`[Face API] verifyFace called with imageUri: ${imageUri}`);

        const formData = new FormData();

        formData.append('file', {
            uri: imageUri,
            type: 'image/jpeg',
            name: 'face.jpg',
        } as any);

        if (classId) {
            formData.append('class_id', classId);
        }

        const token = await getAccessToken();
        if (!token) {
            return {
                success: false,
                match: false,
                error: 'Your session expired. Please log in again.',
                failureKind: 'auth',
            };
        }

        console.log(`[Face API] Sending verify request to ${API_CONFIG.FACE_API_URL}/verify-face`);
        const apiResponse = await fetch(`${API_CONFIG.FACE_API_URL}/verify-face`, {
            method: 'POST',
            body: formData,
            headers: {
                'ngrok-skip-browser-warning': 'true',
                Authorization: `Bearer ${token}`,
            },
            cache: 'no-cache',
        });

        console.log(`[Face API] Response status: ${apiResponse.status}`);
        const data = await apiResponse.json();
        if (__DEV__) {
            const sanitizedData = { success: data.success, match: data.match, confidence: data.confidence };
            console.log(`[Face API] Response (sanitized):`, sanitizedData);
        }

        if (!apiResponse.ok) {
            const raw = detailToString(data.detail) || 'Face matching service failed';
            const failureKind = classifyVerifyFailure(raw, apiResponse.status);
            const error =
                failureKind === 'system'
                    ? 'Face matching is temporarily unavailable. This is a system issue — try again in a moment.'
                    : failureKind === 'auth'
                      ? 'Your session expired. Please log in again.'
                      : raw;
            return {
                success: false,
                match: false,
                error,
                failureKind,
            };
        }

        // The API applies the authoritative similarity threshold. Confidence is
        // informational and may be omitted by boolean-only verification RPCs.
        const matched = Boolean(data.match);

        if (!matched) {
            const apiMessage = typeof data.message === 'string' ? data.message : '';
            const isNoFace = /no face detected/i.test(apiMessage);
            const failureKind: FaceVerifyFailureKind = isNoFace
                ? 'no_face'
                : 'no_match';

            const error = isNoFace
                ? 'No face detected in this photo. Retake with your face clearly visible.'
                : apiMessage ||
                  "Face not recognized. This photo doesn't match your registered profile — retake and try again.";

            return {
                success: true,
                match: false,
                confidence: data.confidence,
                message: apiMessage,
                error,
                failureKind,
            };
        }

        return {
            success: true,
            match: true,
            user_id: data.user_id,
            email: data.email,
            full_name: data.full_name,
            reg_number: data.reg_number,
            confidence: data.confidence,
            message: data.message,
        };
    } catch (error) {
        console.error('Face verification error:', error);
        return {
            success: false,
            match: false,
            error: "Couldn't reach the server. Check your connection and try again.",
            failureKind: 'network',
        };
    }
}

// Check API health status.
export async function checkApiHealth(): Promise<boolean> {
    try {
        const response = await fetch(`${API_CONFIG.FACE_API_URL}/`, {
            method: 'GET',
            headers: {
                'ngrok-skip-browser-warning': 'true',
            },
        });
        return response.ok;
    } catch {
        return false;
    }
}

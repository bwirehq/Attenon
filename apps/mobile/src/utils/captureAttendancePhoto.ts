import { Platform } from 'react-native';
import type { Camera, PhotoFile } from 'react-native-vision-camera';

/**
 * Capture a still for attendance via VisionCamera `takePhoto`.
 * On iOS Simulator + MockMyCam, VisionCamera is patched to write via
 * SimCamFakePhoto.fileDataRepresentation (plain JPEG) instead of the
 * metadata-customizer path that SIGSEGVs — see FileUtils / PhotoCaptureDelegate.
 */
export async function captureAttendancePhoto(
    camera: Camera,
    options?: { flash?: 'off' | 'on' | 'auto' },
): Promise<PhotoFile> {
    try {
        return await camera.takePhoto({
            flash: options?.flash ?? 'off',
            enableShutterSound: false,
        });
    } catch (err) {
        // Last-resort fallback if photo output still fails under a virtual camera.
        if (Platform.OS === 'ios') {
            console.warn('[captureAttendancePhoto] takePhoto failed, falling back to takeSnapshot', err);
            return camera.takeSnapshot({ quality: 90 });
        }
        throw err;
    }
}

/** Session runtime noise from FigCaptureSessionSimulator under MockMyCam. */
export function isBenignSimulatorCameraError(error: unknown): boolean {
    const message =
        typeof error === 'string'
            ? error
            : error && typeof error === 'object' && 'message' in error
              ? String((error as { message?: unknown }).message)
              : String(error ?? '');
    return (
        message.includes('-12782') ||
        message.includes('-11800') ||
        message.includes('FigCaptureSessionSimulator') ||
        message.includes('AVFoundationErrorDomain')
    );
}

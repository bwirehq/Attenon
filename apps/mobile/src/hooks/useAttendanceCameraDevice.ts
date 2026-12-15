import { useMemo } from 'react';
import { useCameraDevice, useCameraDevices } from 'react-native-vision-camera';

/**
 * Prefer front selfie cam, then back, then any discovered device
 * (MockMyCam / SimCam may report as external or only via Discovery fallback).
 */
export function useAttendanceCameraDevice() {
    const frontDevice = useCameraDevice('front');
    const backDevice = useCameraDevice('back');
    const externalDevice = useCameraDevice('external');
    const devices = useCameraDevices();

    return useMemo(
        () => frontDevice ?? backDevice ?? externalDevice ?? devices[0],
        [frontDevice, backDevice, externalDevice, devices],
    );
}

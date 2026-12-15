import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    ActivityIndicator,
    Dimensions,
    Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppSymbol } from '../components/AppSymbol';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { verifyFace, type FaceVerifyFailureKind } from '../services/face-api';
import { logAttendance, getActiveSession } from '../services/data';
import { getCurrentUser } from '../services/session';
import { Class } from '../lib/supabase';
import {
    Camera,
    useCameraPermission,
    useFrameProcessor,
    type CameraRuntimeError,
} from 'react-native-vision-camera';
import { useFaceDetector } from 'react-native-vision-camera-face-detector';
import { useAttendanceCameraDevice } from '../hooks/useAttendanceCameraDevice';
import { useFaceValidation } from '../hooks/useFaceValidation';
import {
    captureAttendancePhoto,
    isBenignSimulatorCameraError,
} from '../utils/captureAttendancePhoto';
import { Worklets } from 'react-native-worklets-core';

interface FaceAttendanceScreenProps {
    classData: Class | null;
    onBack: () => void;
    onComplete: () => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const CAMERA_SIZE = Math.min(SCREEN_W - layout.spacing.lg * 2, SCREEN_H * 0.48, 420);

export const FaceAttendanceScreen = ({ classData, onBack, onComplete }: FaceAttendanceScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const [verifying, setVerifying] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [errorKind, setErrorKind] = useState<FaceVerifyFailureKind | null>(null);
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [isCameraActive, setIsCameraActive] = useState(true);
    const [deviceWaitTimedOut, setDeviceWaitTimedOut] = useState(false);

    const clearError = useCallback(() => {
        setError(null);
        setErrorKind(null);
    }, []);

    const showError = useCallback((message: string, kind: FaceVerifyFailureKind = 'system') => {
        setError(message);
        setErrorKind(kind);
    }, []);

    const device = useAttendanceCameraDevice();
    const { hasPermission, requestPermission } = useCameraPermission();
    const camera = useRef<Camera>(null);

    const { detectFaces } = useFaceDetector({
        performanceMode: 'fast',
        classificationMode: 'all',
        minFaceSize: 0.15,
    });

    const cameraReady = !!device && hasPermission && isCameraActive && !capturedImage && !success;

    const {
        validationState,
        currentInstruction,
        processFaces,
        resetValidation,
        isReadyToCapture,
    } = useFaceValidation({
        enabled: cameraReady && !verifying,
    });

    const runProcessFaces = useMemo(
        () => Worklets.createRunOnJS(processFaces),
        [processFaces]
    );

    const frameProcessor = useFrameProcessor((frame) => {
        'worklet';
        const faces = detectFaces(frame);
        runProcessFaces(faces, frame.width, frame.height);
    }, [detectFaces, runProcessFaces]);

    useEffect(() => {
        if (!hasPermission) {
            requestPermission();
        }
    }, [hasPermission, requestPermission]);

    // Don't spin forever if the front camera never appears (simulator / denied hardware)
    useEffect(() => {
        if (device || !hasPermission) {
            setDeviceWaitTimedOut(false);
            return;
        }
        const t = setTimeout(() => setDeviceWaitTimedOut(true), 3500);
        return () => clearTimeout(t);
    }, [device, hasPermission]);

    const handleCameraError = useCallback((err: CameraRuntimeError) => {
        if (isBenignSimulatorCameraError(err)) {
            // FigCaptureSessionSimulator posts -11800/-12782 under MockMyCam; preview still works.
            return;
        }
        console.warn('[FaceAttendance] Camera error:', err);
        showError(err.message || 'Camera error', 'system');
    }, [showError]);

    const handleTakePicture = useCallback(async () => {
        if (!camera.current || verifying || !isCameraActive) return;

        clearError();
        try {
            const photo = await captureAttendancePhoto(camera.current);
            setCapturedImage(`file://${photo.path}`);
            setIsCameraActive(false);
        } catch (err) {
            console.error('[FaceAttendance] Capture error:', err);
            showError('Failed to take picture. Please try again.', 'system');
        }
    }, [verifying, isCameraActive, clearError, showError]);

    useEffect(() => {
        if (isReadyToCapture && !capturedImage && !verifying && !success && isCameraActive) {
            handleTakePicture();
        }
    }, [isReadyToCapture, capturedImage, verifying, success, isCameraActive, handleTakePicture]);

    const handleRetake = () => {
        setCapturedImage(null);
        clearError();
        setVerifying(false);
        setIsCameraActive(true);
        resetValidation();
    };

    const handlePickPhoto = useCallback(async () => {
        clearError();
        try {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
                showError('Photo library permission is required to continue without a camera.', 'system');
                return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.85,
            });
            if (result.canceled || !result.assets?.[0]?.uri) return;
            setCapturedImage(result.assets[0].uri);
            setIsCameraActive(false);
        } catch (err) {
            console.error('[FaceAttendance] Pick photo error:', err);
            showError('Could not open photo library.', 'system');
        }
    }, [clearError, showError]);

    const handleVerifyAndMark = async () => {
        if (!capturedImage || !classData) return;

        setVerifying(true);
        clearError();

        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('TIMEOUT')), 15000)
        );

        try {
            const currentUser = await getCurrentUser();
            if (!currentUser) {
                showError('Your session expired. Please log in again.', 'auth');
                setVerifying(false);
                return;
            }

            const verification = (await Promise.race([
                verifyFace(capturedImage, classData.id),
                timeoutPromise,
            ])) as Awaited<ReturnType<typeof verifyFace>>;

            if (!verification.success || !verification.match) {
                showError(
                    verification.error ||
                        verification.message ||
                        'Face not recognized. Retake your photo and try again.',
                    verification.failureKind ?? 'no_match',
                );
                setVerifying(false);
                return;
            }

            const activeSession = await getActiveSession(classData.id);
            if (!activeSession || !activeSession.is_active) {
                showError('No active attendance session for this class right now.', 'system');
                setVerifying(false);
                return;
            }

            const result = await logAttendance(
                currentUser.id,
                classData.id,
                activeSession.id,
                'present',
                verification.confidence
            );

            if (result) {
                setSuccess(true);
            } else {
                showError("Couldn't save attendance. Please try again.", 'system');
            }
        } catch (err: any) {
            console.error('Attendance error:', err);
            if (err.message === 'TIMEOUT') {
                showError('Request timed out. Check your connection and try again.', 'network');
            } else {
                showError('Something went wrong. Please try again.', 'system');
            }
        } finally {
            setVerifying(false);
        }
    };

    const verificationFailed = !!error && !!capturedImage && !success;
    const canRetryVerify =
        verificationFailed && (errorKind === 'system' || errorKind === 'network');

    const pageBg = isDark ? colorPalette.grey[950] : '#F3F4F6';
    const surface = isDark ? colorPalette.grey[900] : '#FFFFFF';
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';

    const ringColor =
        validationState === 'SUCCESS'
            ? '#22C55E'
            : validationState === 'LIVENESS_CHECK'
                ? colorPalette.frozenLake[500]
                : error
                    ? colors.error
                    : hairline;

    if (!classData) {
        return (
            <View style={[styles.container, { backgroundColor: pageBg, justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={{ color: ink, fontFamily: 'Montserrat_600SemiBold' }}>No class selected.</Text>
                <TouchableOpacity onPress={onBack} style={{ marginTop: 20 }}>
                    <Text style={{ color: colorPalette.frozenLake[500], fontFamily: 'Montserrat_600SemiBold' }}>Go Back</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const noCamera = !device && deviceWaitTimedOut;
    const statusText = capturedImage
        ? 'Review your photo'
        : !hasPermission
            ? 'Camera permission needed'
            : noCamera
                ? Platform.OS === 'ios'
                    ? 'No virtual camera yet — arm MockMyCam (Mac webcam), then relaunch'
                    : 'No camera found — pick a photo to continue'
                : !device
                    ? 'Starting camera…'
                    : currentInstruction;

    return (
        <View style={[styles.container, { backgroundColor: pageBg }]}>
            <View style={[styles.header, { paddingTop: insets.top + layout.spacing.sm, backgroundColor: colors.black }]}>
                <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                    <AppSymbol
                        name="xmark"
                        size={18}
                        tintColor="#fff"
                        weight="semibold"
                        fallback={<Ionicons name="close" size={22} color="#fff" />}
                    />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Mark Attendance</Text>
                <View style={styles.headerSide} />
            </View>

            <View style={[styles.body, { backgroundColor: surface }]}>
                <View style={styles.classBlock}>
                    <Text style={[styles.courseCode, { color: muted }]}>{classData.course_code}</Text>
                    <Text style={[styles.classTitle, { color: ink }]} numberOfLines={2}>
                        {classData.title}
                    </Text>
                </View>

                {success ? (
                    <View style={styles.successBlock}>
                        <View style={styles.successCircle}>
                            <Ionicons name="checkmark" size={48} color="#fff" />
                        </View>
                        <Text style={[styles.successTitle, { color: ink }]}>Attendance marked</Text>
                        <Text style={[styles.successBody, { color: muted }]}>
                            {classData.course_code} · {classData.title}
                        </Text>
                        <TouchableOpacity style={styles.primaryBtn} onPress={onComplete} activeOpacity={0.85}>
                            <Text style={styles.primaryBtnText}>Continue</Text>
                            <Ionicons name="arrow-forward" size={18} color="#fff" />
                        </TouchableOpacity>
                    </View>
                ) : (
                    <>
                        <View style={[styles.cameraRing, { borderColor: ringColor, width: CAMERA_SIZE, height: CAMERA_SIZE }]}>
                            {capturedImage ? (
                                <Image source={{ uri: capturedImage }} style={styles.cameraFill} />
                            ) : !hasPermission ? (
                                <View style={styles.cameraPlaceholder}>
                                    <Ionicons name="camera-outline" size={48} color={muted} />
                                    <Text style={[styles.placeholderText, { color: muted }]}>
                                        Allow camera access to continue
                                    </Text>
                                </View>
                            ) : !device ? (
                                <View style={styles.cameraPlaceholder}>
                                    {deviceWaitTimedOut ? (
                                        <>
                                            <Ionicons name="videocam-off-outline" size={48} color={muted} />
                                            <Text style={[styles.placeholderText, { color: muted }]}>
                                                {Platform.OS === 'ios'
                                                    ? 'Waiting for Mac camera (MockMyCam / SimCam)'
                                                    : 'No camera found'}
                                            </Text>
                                            <TouchableOpacity
                                                onPress={() => {
                                                    setDeviceWaitTimedOut(false);
                                                    requestPermission();
                                                }}
                                                style={styles.retryLink}
                                            >
                                                <Text style={styles.retryLinkText}>Scan again</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity onPress={handlePickPhoto} style={styles.retryLink}>
                                                <Text style={[styles.retryLinkText, { color: muted }]}>
                                                    Or choose a photo
                                                </Text>
                                            </TouchableOpacity>
                                        </>
                                    ) : (
                                        <>
                                            <ActivityIndicator size="large" color={ink} />
                                            <Text style={[styles.placeholderText, { color: muted }]}>
                                                Starting camera…
                                            </Text>
                                        </>
                                    )}
                                </View>
                            ) : (
                                <Camera
                                    ref={camera}
                                    style={styles.cameraFill}
                                    device={device}
                                    isActive={isCameraActive && !success}
                                    photo
                                    video
                                    frameProcessor={frameProcessor}
                                    onError={handleCameraError}
                                />
                            )}

                            {verifying ? (
                                <View style={styles.busyOverlay}>
                                    <ActivityIndicator size="large" color="#fff" />
                                    <Text style={styles.busyText}>Verifying…</Text>
                                </View>
                            ) : null}
                        </View>

                        <Text style={[styles.status, { color: validationState === 'SUCCESS' ? '#16A34A' : muted }]}>
                            {statusText}
                        </Text>

                        {error ? (
                            <View style={styles.errorBox}>
                                <Ionicons name="alert-circle" size={18} color={colors.error} />
                                <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
                            </View>
                        ) : null}

                        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                            {!capturedImage ? (
                                noCamera ? (
                                    <TouchableOpacity
                                        style={styles.primaryBtn}
                                        onPress={handlePickPhoto}
                                        activeOpacity={0.85}
                                    >
                                        <Ionicons name="images-outline" size={22} color="#fff" />
                                        <Text style={styles.primaryBtnText}>Choose Photo</Text>
                                    </TouchableOpacity>
                                ) : hasPermission ? (
                                    <TouchableOpacity
                                        style={[
                                            styles.primaryBtn,
                                            { opacity: !device || verifying ? 0.5 : 1 },
                                        ]}
                                        onPress={handleTakePicture}
                                        disabled={!device || verifying}
                                        activeOpacity={0.85}
                                    >
                                        <Ionicons name="scan-outline" size={22} color="#fff" />
                                        <Text style={styles.primaryBtnText}>Capture & Mark</Text>
                                    </TouchableOpacity>
                                ) : (
                                    <TouchableOpacity
                                        style={styles.primaryBtn}
                                        onPress={requestPermission}
                                        activeOpacity={0.85}
                                    >
                                        <Ionicons name="camera-outline" size={22} color="#fff" />
                                        <Text style={styles.primaryBtnText}>Allow Camera</Text>
                                    </TouchableOpacity>
                                )
                            ) : verificationFailed ? (
                                <>
                                    <TouchableOpacity
                                        style={[styles.primaryBtn, { opacity: verifying ? 0.7 : 1 }]}
                                        onPress={handleRetake}
                                        disabled={verifying}
                                        activeOpacity={0.85}
                                    >
                                        <Ionicons name="camera-reverse-outline" size={22} color="#fff" />
                                        <Text style={styles.primaryBtnText}>Retake photo</Text>
                                    </TouchableOpacity>
                                    {canRetryVerify ? (
                                        <TouchableOpacity
                                            style={styles.secondaryBtn}
                                            onPress={handleVerifyAndMark}
                                            disabled={verifying}
                                        >
                                            {verifying ? (
                                                <ActivityIndicator color={muted} />
                                            ) : (
                                                <Text style={[styles.secondaryBtnText, { color: muted }]}>
                                                    Try again without retaking
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    ) : null}
                                </>
                            ) : (
                                <>
                                    <TouchableOpacity
                                        style={[styles.primaryBtn, { opacity: verifying ? 0.7 : 1 }]}
                                        onPress={handleVerifyAndMark}
                                        disabled={verifying}
                                        activeOpacity={0.85}
                                    >
                                        {verifying ? (
                                            <ActivityIndicator color="#fff" />
                                        ) : (
                                            <>
                                                <Ionicons name="checkmark-circle-outline" size={22} color="#fff" />
                                                <Text style={styles.primaryBtnText}>Verify & Mark</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.secondaryBtn}
                                        onPress={handleRetake}
                                        disabled={verifying}
                                    >
                                        <Text style={[styles.secondaryBtnText, { color: muted }]}>Retake photo</Text>
                                    </TouchableOpacity>
                                </>
                            )}
                        </View>
                    </>
                )}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: layout.spacing.lg,
        paddingBottom: layout.spacing.lg,
    },
    headerSide: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        flex: 1,
        textAlign: 'center',
        fontSize: 17,
        fontFamily: 'Montserrat_700Bold',
        color: '#fff',
        letterSpacing: -0.2,
    },
    body: {
        flex: 1,
        marginTop: -18,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: layout.spacing.lg,
        alignItems: 'center',
    },
    classBlock: {
        alignItems: 'center',
        paddingHorizontal: layout.spacing.xl,
        marginBottom: layout.spacing.lg,
        gap: 4,
    },
    courseCode: {
        fontSize: 12,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
    },
    classTitle: {
        fontSize: 22,
        fontFamily: 'Montserrat_700Bold',
        textAlign: 'center',
        letterSpacing: -0.4,
    },
    cameraRing: {
        borderRadius: CAMERA_SIZE / 2,
        borderWidth: 3,
        overflow: 'hidden',
        backgroundColor: '#111',
        justifyContent: 'center',
        alignItems: 'center',
    },
    cameraFill: {
        width: '100%',
        height: '100%',
    },
    cameraPlaceholder: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        paddingHorizontal: 24,
        backgroundColor: colorPalette.grey[100],
    },
    placeholderText: {
        fontSize: 14,
        fontFamily: 'Montserrat_500Medium',
        textAlign: 'center',
    },
    retryLink: {
        marginTop: 4,
        padding: 8,
    },
    retryLinkText: {
        fontFamily: 'Montserrat_600SemiBold',
        color: colorPalette.frozenLake[600],
        fontSize: 14,
    },
    busyOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    busyText: {
        color: '#fff',
        fontFamily: 'Montserrat_600SemiBold',
        fontSize: 15,
    },
    status: {
        marginTop: layout.spacing.lg,
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        textAlign: 'center',
        paddingHorizontal: layout.spacing.xl,
    },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FEE2E2',
        padding: 12,
        borderRadius: 12,
        marginTop: layout.spacing.md,
        marginHorizontal: layout.spacing.lg,
        alignSelf: 'stretch',
    },
    errorText: {
        flex: 1,
        fontFamily: 'Montserrat_500Medium',
        fontSize: 13,
    },
    footer: {
        marginTop: 'auto',
        width: '100%',
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.lg,
        gap: 10,
    },
    primaryBtn: {
        height: 56,
        borderRadius: 999,
        backgroundColor: '#111111',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    primaryBtnText: {
        color: '#fff',
        fontSize: 16,
        fontFamily: 'Montserrat_700Bold',
    },
    secondaryBtn: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    secondaryBtnText: {
        fontFamily: 'Montserrat_600SemiBold',
        fontSize: 14,
    },
    successBlock: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: layout.spacing.xl,
        gap: 12,
        width: '100%',
    },
    successCircle: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: '#22C55E',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    successTitle: {
        fontSize: 24,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.3,
    },
    successBody: {
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
        textAlign: 'center',
        marginBottom: 16,
    },
});

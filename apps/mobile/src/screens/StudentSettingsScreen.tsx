import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, BackHandler, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { getCurrentProfile, logout } from '../services/auth';
import { hasPIN, isBiometricEnabled, setBiometricEnabled as saveBiometricEnabled, checkBiometricAvailability, deletePIN, canEnableBiometrics, authenticateWithBiometric, getLockTimeout, setLockTimeout } from '../services/security';
import type { Profile } from '../lib/supabase';
import { CustomAlert } from '../components/CustomAlert';

interface StudentSettingsScreenProps {
    onBack?: () => void;
    hideBack?: boolean;
    onLogout?: () => void;
    onNavigateToPINSetup?: () => void;
    onNavigateToFaceSetup?: () => void;
    onNavigateToProfile?: () => void;
    onNavigateToCourses?: () => void;
    isActive?: boolean;
}

interface SettingItem {
    id: string;
    icon: string;
    title: string;
    subtitle?: string;
    type: 'navigation' | 'toggle' | 'action';
    value?: boolean;
    onPress?: () => void;
    onToggle?: (value: boolean) => void;
    showChevron?: boolean;
    danger?: boolean;
}

const CACHE_KEY_PROFILE = '@student_settings_profile';
const CACHE_KEY_SECURITY = '@student_settings_security';

export const StudentSettingsScreen = ({ onBack, hideBack, onLogout, onNavigateToPINSetup, onNavigateToFaceSetup, onNavigateToProfile, onNavigateToCourses, isActive }: StudentSettingsScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!isActive || hideBack) return;
        const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
            if (onBack) {
                onBack();
                return true;
            }
            return false;
        });
        return () => backHandler.remove();
    }, [onBack, isActive, hideBack]);

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(shimmerAnimation, {
                    toValue: 1,
                    duration: 1500,
                    useNativeDriver: true,
                }),
                Animated.timing(shimmerAnimation, {
                    toValue: 0,
                    duration: 1500,
                    useNativeDriver: true,
                }),
            ])
        );
        animation.start();
        return () => animation.stop();
    }, []);

    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);
    const [emailNotifications, setEmailNotifications] = useState(true);
    const [biometricEnabled, setBiometricEnabled] = useState(false);
    const [hasPinSet, setHasPinSet] = useState(false);
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const [lockTimeout, setLockTimeoutState] = useState(30000);

    // Custom Alert State
    const [alertConfig, setAlertConfig] = useState<{
        visible: boolean;
        title: string;
        message: string;
        icon?: string;
        iconColor?: string;
        actions: Array<{ text: string; onPress?: () => void; style?: 'default' | 'cancel' | 'destructive' }>;
    }>({
        visible: false,
        title: '',
        message: '',
        actions: [],
    });

    const showAlert = (title: string, message: string, actions: any[], icon?: string, iconColor?: string) => {
        setAlertConfig({
            visible: true,
            title,
            message,
            actions,
            icon,
            iconColor,
        });
    };

    useEffect(() => {
        if (isActive === false) return;

        let isCancelled = false;

        const loadCachedData = async () => {
            try {
                const cachedProfile = await AsyncStorage.getItem(CACHE_KEY_PROFILE);
                if (isCancelled) return;

                const cachedSecurity = await AsyncStorage.getItem(CACHE_KEY_SECURITY);
                if (isCancelled) return;

                if (cachedProfile) {
                    setProfile(JSON.parse(cachedProfile));
                    setLoading(false);
                    setIsInitialLoad(false);
                }

                if (cachedSecurity) {
                    const securityData = JSON.parse(cachedSecurity);
                    if (!isCancelled) {
                        setHasPinSet(securityData.hasPinSet);
                        setBiometricEnabled(securityData.biometricEnabled);
                        setBiometricAvailable(securityData.biometricAvailable);
                        setLockTimeoutState(securityData.lockTimeout);
                    }
                }

                if (!isCancelled) {
                    loadProfile(() => isCancelled);
                    loadSecuritySettings(() => isCancelled);
                }
            } catch (error) {
                console.error('Error loading cached data:', error);
                if (!isCancelled) {
                    loadProfile(() => isCancelled);
                    loadSecuritySettings(() => isCancelled);
                }
            }
        };

        loadCachedData();

        return () => {
            isCancelled = true;
        };
    }, [isActive]);

    const loadProfile = async (isCancelledFn?: () => boolean) => {
        try {
            const userProfile = await getCurrentProfile();
            if (isCancelledFn?.()) return;
            if (userProfile != null) {
                setProfile(userProfile);
                await AsyncStorage.setItem(CACHE_KEY_PROFILE, JSON.stringify(userProfile));
            }
        } catch (error) {
            console.error('Error loading profile:', error);
        } finally {
            if (!isCancelledFn?.()) {
                setLoading(false);
                setIsInitialLoad(false);
            }
        }
    };

    const loadSecuritySettings = async (isCancelledFn?: () => boolean) => {
        try {
            const pinExists = await hasPIN();
            if (isCancelledFn?.()) return;
            const biometric = await isBiometricEnabled();
            if (isCancelledFn?.()) return;
            const available = await checkBiometricAvailability();
            if (isCancelledFn?.()) return;
            const timeout = await getLockTimeout();
            if (isCancelledFn?.()) return;

            const securityData = {
                hasPinSet: pinExists,
                biometricEnabled: biometric,
                biometricAvailable: available?.available ?? false,
                lockTimeout: timeout ?? 30000
            };

            setHasPinSet(securityData.hasPinSet);
            setBiometricEnabled(securityData.biometricEnabled);
            setBiometricAvailable(securityData.biometricAvailable);
            setLockTimeoutState(securityData.lockTimeout);

            await AsyncStorage.setItem(CACHE_KEY_SECURITY, JSON.stringify(securityData));
        } catch (error) {
            console.error('Error loading security settings:', error);
            setHasPinSet(false);
            setBiometricEnabled(false);
            setBiometricAvailable(false);
            setLockTimeoutState(30000);
        }
    };

    const handleRemovePIN = async () => {
        showAlert(
            'Remove PIN',
            'Are you sure you want to remove your PIN? This will disable the app lock security.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await deletePIN();
                        if (success) {
                            setHasPinSet(false);
                            setBiometricEnabled(false);
                            showAlert('Success', 'PIN removed successfully.', [{ text: 'OK' }], 'checkmark-circle-outline', colorPalette.yellowGreen[500]);
                        } else {
                            showAlert('Error', 'Failed to remove PIN.', [{ text: 'OK' }], 'alert-circle-outline', '#EF4444');
                        }
                    },
                },
            ],
            'keypad-outline',
            '#EF4444'
        );
    };

    const handleSetupPIN = () => {
        if (hasPinSet) {
            showAlert(
                'PIN Security',
                'What would you like to do with your PIN?',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Remove PIN',
                        style: 'destructive',
                        onPress: handleRemovePIN,
                    },
                    {
                        text: 'Change PIN',
                        onPress: () => {
                            onNavigateToPINSetup?.();
                        },
                    },
                ],
                'keypad-outline'
            );
        } else {
            onNavigateToPINSetup?.();
        }
    };

    const handleBiometricToggle = async (value: boolean) => {
        if (value) {
            const canEnable = await canEnableBiometrics();
            if (!canEnable.canEnable) {
                const isPinMissing = canEnable.error?.includes('PIN');
                showAlert(
                    isPinMissing ? 'PIN Required' : 'Not Available',
                    canEnable.error || 'Cannot enable biometrics.',
                    isPinMissing ? [
                        { text: 'Cancel', style: 'cancel' },
                        {
                            text: 'Setup PIN',
                            onPress: () => {
                                onNavigateToPINSetup?.();
                            },
                        },
                    ] : [{ text: 'OK' }],
                    isPinMissing ? 'lock-closed-outline' : 'alert-circle-outline',
                    isPinMissing ? colors.primary : '#EF4444'
                );
                return;
            }

            const biometricSuccess = await authenticateWithBiometric();
            if (!biometricSuccess) {
                showAlert('Auth Failed', 'Biometric authentication failed. Please try again.', [{ text: 'OK' }], 'finger-print-outline', '#EF4444');
                return;
            }

            const success = await saveBiometricEnabled(true);
            if (success) {
                setBiometricEnabled(true);
                showAlert('Success', 'Biometric authentication enabled successfully.', [{ text: 'OK' }], 'checkmark-circle-outline', colorPalette.yellowGreen[500]);
            } else {
                showAlert('Error', 'Failed to save biometric settings.', [{ text: 'OK' }], 'alert-circle-outline', '#EF4444');
            }
        } else {
            const success = await saveBiometricEnabled(false);
            if (success) {
                setBiometricEnabled(false);
            } else {
                showAlert('Error', 'Failed to update biometric settings.', [{ text: 'OK' }], 'alert-circle-outline', '#EF4444');
            }
        }
    };

    const handleTimeoutPress = () => {
        const options = [
            { label: 'Immediate', value: 0 },
            { label: '30 Seconds', value: 30000 },
            { label: '1 Minute', value: 60000 },
            { label: '5 Minutes', value: 300000 },
            { label: '10 Minutes', value: 600000 },
        ];

        showAlert(
            'App Lock Timeout',
            'Select how long the app stays unlocked after leaving it:',
            options.map(opt => ({
                text: opt.label,
                onPress: async () => {
                    const success = await setLockTimeout(opt.value);
                    if (success) {
                        setLockTimeoutState(opt.value);
                    }
                }
            })),
            'timer-outline'
        );
    };

    const handleLogout = () => {
        showAlert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Logout',
                    style: 'destructive',
                    onPress: async () => {
                        const result = await logout();
                        if (result.success) {
                            onLogout?.();
                        } else {
                            showAlert('Error', result.error || 'Failed to logout', [{ text: 'OK' }], 'alert-circle-outline', '#EF4444');
                        }
                    },
                },
            ],
            'log-out-outline',
            '#EF4444'
        );
    };

    const handleFaceRegistration = () => {
        if (profile?.is_face_registered) {
            showAlert(
                'Face Already Registered',
                'Your face is already registered. Would you like to update your face data?',
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Update Face', onPress: () => onNavigateToFaceSetup?.() },
                ],
                'scan-outline',
                colors.primary
            );
        } else {
            onNavigateToFaceSetup?.();
        }
    };

    const handleChangePassword = () => {
        showAlert('Coming Soon', 'This feature will be available in the next update.', [{ text: 'Got it' }], 'lock-closed-outline');
    };

    const handlePrivacyPolicy = () => {
        showAlert('Coming Soon', 'This feature will be available in the next update.', [{ text: 'Got it' }], 'shield-checkmark-outline');
    };

    const handleTermsOfService = () => {
        showAlert('Coming Soon', 'This feature will be available in the next update.', [{ text: 'Got it' }], 'document-text-outline');
    };

    const handleAbout = () => {
        showAlert(
            'About Attenon',
            'Version 1.0.0\n\nA biometric school attendance system using Face Verification.\n\n© 2026 Attenon. All rights reserved.',
            [{ text: 'Close' }],
            'information-circle-outline'
        );
    };

    const handleContactSupport = () => {
        showAlert(
            'Contact Support',
            'Email: support@attenon.com\nPhone: +234 XXX XXX XXXX',
            [{ text: 'Close' }],
            'help-circle-outline'
        );
    };

    const accountSettings: SettingItem[] = [
        {
            id: 'profile',
            icon: 'person-outline',
            title: 'Profile',
            subtitle: profile?.full_name || profile?.email || 'View your profile',
            type: 'navigation',
            onPress: () => onNavigateToProfile?.(),
            showChevron: true,
        },
        {
            id: 'courses',
            icon: 'library-outline',
            title: 'My Courses',
            subtitle: 'View enrolled courses',
            type: 'navigation',
            onPress: () => onNavigateToCourses?.(),
            showChevron: true,
        },
        {
            id: 'face-registration',
            icon: 'scan-outline',
            title: 'Face Verification',
            subtitle: profile?.is_face_registered ? 'Registered' : 'Not Registered',
            type: 'navigation',
            onPress: handleFaceRegistration,
            showChevron: true,
        },
        {
            id: 'setup-pin',
            icon: 'keypad-outline',
            title: 'Setup PIN',
            subtitle: hasPinSet ? 'Change or remove PIN' : 'Set up app lock PIN',
            type: 'navigation',
            onPress: handleSetupPIN,
            showChevron: true,
        },
        {
            id: 'change-password',
            icon: 'lock-closed-outline',
            title: 'Change Password',
            type: 'navigation',
            onPress: handleChangePassword,
            showChevron: true,
        },
    ];

    const notificationSettings: SettingItem[] = [
        {
            id: 'notifications',
            icon: 'notifications-outline',
            title: 'Push Notifications',
            subtitle: 'Receive notifications on your device',
            type: 'toggle',
            value: notificationsEnabled,
            onToggle: setNotificationsEnabled,
        },
        {
            id: 'email-notifications',
            icon: 'mail-outline',
            title: 'Email Notifications',
            subtitle: 'Receive notifications via email',
            type: 'toggle',
            value: emailNotifications,
            onToggle: setEmailNotifications,
        },
    ];

    const securitySettings: SettingItem[] = [
        {
            id: 'biometrics',
            icon: 'finger-print-outline',
            title: 'Biometrics',
            subtitle: biometricAvailable
                ? (biometricEnabled ? 'Enabled' : 'Use fingerprint or Face ID')
                : 'Not available on this device',
            type: 'toggle',
            value: biometricEnabled,
            onToggle: handleBiometricToggle,
        },
        {
            id: 'lock-timeout',
            icon: 'timer-outline',
            title: 'Lock Timeout',
            subtitle: lockTimeout === 0 ? 'Immediate' : `${lockTimeout / 60000 >= 1 ? `${lockTimeout / 60000}m` : `${lockTimeout / 1000}s`}`,
            type: 'navigation',
            onPress: handleTimeoutPress,
            showChevron: true,
        },
    ];

    const privacySettings: SettingItem[] = [
        {
            id: 'privacy-policy',
            icon: 'shield-checkmark-outline',
            title: 'Privacy Policy',
            type: 'navigation',
            onPress: handlePrivacyPolicy,
            showChevron: true,
        },
        {
            id: 'terms',
            icon: 'document-text-outline',
            title: 'Terms of Service',
            type: 'navigation',
            onPress: handleTermsOfService,
            showChevron: true,
        },
    ];

    const aboutSettings: SettingItem[] = [
        {
            id: 'about',
            icon: 'information-circle-outline',
            title: 'About',
            subtitle: 'Version 1.0.0',
            type: 'navigation',
            onPress: handleAbout,
            showChevron: true,
        },
        {
            id: 'support',
            icon: 'help-circle-outline',
            title: 'Help & Support',
            type: 'navigation',
            onPress: handleContactSupport,
            showChevron: true,
        },
    ];

    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const stripBg = isDark ? colorPalette.grey[900] : colorPalette.grey[50];
    const accent = isDark ? colorPalette.frozenLake[300] : colorPalette.frozenLake[600];

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.7],
    });

    const initials =
        (profile?.full_name || 'Student')
            .trim()
            .split(/\s+/)
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2) || 'ST';

    const renderSettingItem = (item: SettingItem, idx: number, total: number) => {
        const textColor = item.danger ? colors.danger : ink;
        return (
            <TouchableOpacity
                key={item.id}
                style={[
                    styles.settingRow,
                    idx < total - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: hairline,
                    },
                ]}
                onPress={item.type === 'toggle' ? undefined : item.onPress}
                activeOpacity={item.type === 'toggle' ? 1 : 0.7}
                disabled={item.type === 'toggle'}
            >
                <Ionicons
                    name={item.icon as any}
                    size={20}
                    color={item.danger ? colors.danger : muted}
                    style={styles.settingIcon}
                />
                <View style={styles.settingText}>
                    <Text style={[styles.settingTitle, { color: textColor }]}>{item.title}</Text>
                    {item.subtitle ? (
                        <Text style={[styles.settingSubtitle, { color: muted }]} numberOfLines={1}>
                            {item.subtitle}
                        </Text>
                    ) : null}
                </View>
                {item.type === 'toggle' ? (
                    <Switch
                        value={item.value}
                        onValueChange={item.onToggle}
                        trackColor={{
                            false: isDark ? colorPalette.grey[700] : colorPalette.grey[300],
                            true: colorPalette.frozenLake[500],
                        }}
                        thumbColor={colors.white}
                    />
                ) : item.showChevron ? (
                    <Ionicons name="chevron-forward" size={18} color={muted} />
                ) : null}
            </TouchableOpacity>
        );
    };

    const renderSection = (title: string, items: SettingItem[]) => (
        <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: muted }]}>{title}</Text>
            <View style={[styles.sectionBody, { borderColor: hairline }]}>
                {items.map((item, idx) => renderSettingItem(item, idx, items.length))}
            </View>
        </View>
    );

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scroll, { backgroundColor: pageFill }]}
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingBottom: insets.bottom + (hideBack ? 120 : layout.spacing.xl),
                }}
                showsVerticalScrollIndicator={false}
            >
                <View
                    style={[
                        styles.headerSection,
                        {
                            backgroundColor: colors.black,
                            paddingTop: insets.top + layout.spacing.md,
                        },
                    ]}
                >
                    <View style={styles.headerRow}>
                        {hideBack ? (
                            <View style={styles.headerSide} />
                        ) : (
                            <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                                <Ionicons name="chevron-back" size={22} color="#fff" />
                            </TouchableOpacity>
                        )}
                        <View style={styles.headerCenter}>
                            <Text style={styles.headerTitle}>Settings</Text>
                            <Text style={styles.headerSubtitle}>Account & preferences</Text>
                        </View>
                        <View style={styles.headerSide} />
                    </View>
                </View>

                <View
                    style={[
                        styles.sheet,
                        {
                            backgroundColor: sheetBg,
                            minHeight: layout.window.height * 0.55,
                            flexGrow: 1,
                        },
                    ]}
                >
                <View style={[styles.profileStrip, { backgroundColor: stripBg, borderBottomColor: hairline }]}>
                    {isInitialLoad && !profile ? (
                        <Animated.View
                            style={[
                                styles.avatar,
                                {
                                    backgroundColor: hairline,
                                    opacity: shimmerOpacity,
                                },
                            ]}
                        />
                    ) : (
                        <View style={[styles.avatar, { backgroundColor: isDark ? colorPalette.frozenLake[900] : colorPalette.frozenLake[100] }]}>
                            <Text style={[styles.avatarText, { color: accent }]}>{initials}</Text>
                            {profile?.is_face_registered ? (
                                <View style={styles.verifiedDot}>
                                    <Ionicons name="checkmark" size={10} color="#fff" />
                                </View>
                            ) : null}
                        </View>
                    )}
                    <View style={styles.profileMeta}>
                        <Text style={[styles.profileName, { color: ink }]} numberOfLines={1}>
                            {profile?.full_name || (loading ? 'Loading…' : 'Student')}
                        </Text>
                        <Text style={[styles.profileEmail, { color: muted }]} numberOfLines={1}>
                            {profile?.email || ' '}
                        </Text>
                        {profile?.reg_number ? (
                            <Text style={[styles.profileReg, { color: muted }]}>{profile.reg_number}</Text>
                        ) : null}
                    </View>
                </View>

                {renderSection('Account', accountSettings)}
                {renderSection('Security', securitySettings)}
                {renderSection('Notifications', notificationSettings)}
                {renderSection('Privacy', privacySettings)}
                {renderSection('More', aboutSettings)}

                <TouchableOpacity
                    style={[styles.logoutBtn, { borderColor: hairline }]}
                    onPress={handleLogout}
                    activeOpacity={0.75}
                >
                    <Ionicons name="log-out-outline" size={18} color={colors.danger} />
                    <Text style={[styles.logoutText, { color: colors.danger }]}>Log out</Text>
                </TouchableOpacity>
                <Text style={[styles.versionText, { color: muted }]}>Attenon v1.0.0</Text>
                </View>
            </ScrollView>

            <CustomAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                actions={alertConfig.actions}
                icon={alertConfig.icon}
                iconColor={alertConfig.iconColor}
                onClose={() => setAlertConfig({ ...alertConfig, visible: false })}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    headerSection: {
        paddingHorizontal: layout.spacing.lg,
        paddingBottom: layout.spacing.xxl + 12,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
    },
    headerSide: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerCenter: {
        flex: 1,
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 17,
        fontFamily: 'Montserrat_700Bold',
        color: '#fff',
        letterSpacing: -0.2,
    },
    headerSubtitle: {
        marginTop: 2,
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
        color: 'rgba(255,255,255,0.55)',
    },
    scroll: {
        flex: 1,
    },
    sheet: {
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
        paddingBottom: layout.spacing.lg,
    },
    profileStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: layout.spacing.lg,
        paddingVertical: layout.spacing.lg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        marginBottom: layout.spacing.md,
    },
    avatar: {
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    avatarText: {
        fontSize: 18,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.3,
    },
    verifiedDot: {
        position: 'absolute',
        right: -1,
        bottom: -1,
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: colorPalette.frozenLake[500],
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#fff',
    },
    profileMeta: {
        flex: 1,
        gap: 2,
    },
    profileName: {
        fontSize: 17,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.2,
    },
    profileEmail: {
        fontSize: 13,
        fontFamily: 'Montserrat_400Regular',
    },
    profileReg: {
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
        marginTop: 2,
    },
    section: {
        paddingHorizontal: layout.spacing.lg,
        marginBottom: layout.spacing.lg,
    },
    sectionLabel: {
        fontSize: 11,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        marginBottom: layout.spacing.sm,
        paddingHorizontal: 2,
    },
    sectionBody: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 12,
    },
    settingIcon: {
        width: 22,
        textAlign: 'center',
    },
    settingText: {
        flex: 1,
        gap: 2,
    },
    settingTitle: {
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    settingSubtitle: {
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginHorizontal: layout.spacing.lg,
        marginTop: layout.spacing.sm,
        paddingVertical: 14,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: 12,
    },
    logoutText: {
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
    },
    versionText: {
        textAlign: 'center',
        marginTop: layout.spacing.lg,
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
    },
});


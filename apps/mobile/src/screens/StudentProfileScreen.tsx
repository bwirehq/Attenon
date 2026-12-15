import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { getCurrentUser } from '../services/session';
import type { Profile } from '../lib/supabase';

const CACHE_KEY_PROFILE = '@student_profile_data';

interface StudentProfileScreenProps {
    onBack?: () => void;
}

interface ProfileInfoItem {
    label: string;
    value: string;
    icon: keyof typeof Ionicons.glyphMap;
}

export const StudentProfileScreen = ({ onBack }: StudentProfileScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(shimmerAnimation, {
                    toValue: 1,
                    duration: 1400,
                    useNativeDriver: true,
                }),
                Animated.timing(shimmerAnimation, {
                    toValue: 0,
                    duration: 1400,
                    useNativeDriver: true,
                }),
            ])
        );
        animation.start();
        return () => animation.stop();
    }, []);

    useEffect(() => {
        loadCachedData();
    }, []);

    const loadCachedData = async () => {
        try {
            const cachedProfile = await AsyncStorage.getItem(CACHE_KEY_PROFILE);
            if (cachedProfile) {
                setProfile(JSON.parse(cachedProfile));
                setLoading(false);
                setIsInitialLoad(false);
            }
            loadProfile();
        } catch (error) {
            console.error('Error loading cached profile:', error);
            loadProfile();
        }
    };

    const loadProfile = async () => {
        try {
            const userProfile = await getCurrentUser();
            setProfile(userProfile);
            if (userProfile) {
                await AsyncStorage.setItem(CACHE_KEY_PROFILE, JSON.stringify(userProfile));
            }
        } catch (error) {
            console.error('Error loading profile:', error);
        } finally {
            setLoading(false);
            setIsInitialLoad(false);
        }
    };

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

    const profileInfo: ProfileInfoItem[] = [
        {
            label: 'Full Name',
            value: profile?.full_name || 'Not set',
            icon: 'person-outline',
        },
        {
            label: 'Email',
            value: profile?.email || 'Not set',
            icon: 'mail-outline',
        },
        {
            label: 'Registration Number',
            value: profile?.reg_number || 'Not set',
            icon: 'id-card-outline',
        },
        {
            label: 'Level',
            value: profile?.level || 'Not set',
            icon: 'school-outline',
        },
        {
            label: 'Department',
            value: profile?.department || 'Not set',
            icon: 'business-outline',
        },
        {
            label: 'Faculty',
            value: profile?.faculty || 'Not set',
            icon: 'library-outline',
        },
        {
            label: 'Role',
            value: profile?.role
                ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
                : 'Not set',
            icon: 'person-circle-outline',
        },
        {
            label: 'Face Verification',
            value: profile?.is_face_registered ? 'Verified' : 'Not verified',
            icon: 'scan-outline',
        },
    ];

    const stats = [
        { label: 'Level', value: profile?.level || '—' },
        { label: 'Faculty', value: profile?.faculty || '—' },
        { label: 'Face ID', value: profile?.is_face_registered ? 'Yes' : 'No' },
    ];

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scroll, { backgroundColor: pageFill }]}
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingBottom: insets.bottom + layout.spacing.xl,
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
                        <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                            <Ionicons name="chevron-back" size={22} color="#fff" />
                        </TouchableOpacity>
                        <View style={styles.headerCenter}>
                            <Text style={styles.headerTitle}>My Profile</Text>
                            <Text style={styles.headerSubtitle}>Account details</Text>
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
                    <View style={[styles.hero, { backgroundColor: stripBg, borderBottomColor: hairline }]}>
                        {isInitialLoad && !profile ? (
                            <Animated.View
                                style={[
                                    styles.avatar,
                                    { backgroundColor: hairline, opacity: shimmerOpacity },
                                ]}
                            />
                        ) : (
                            <View
                                style={[
                                    styles.avatar,
                                    {
                                        backgroundColor: isDark
                                            ? colorPalette.frozenLake[900]
                                            : colorPalette.frozenLake[100],
                                    },
                                ]}
                            >
                                <Text style={[styles.avatarText, { color: accent }]}>{initials}</Text>
                                {profile?.is_face_registered ? (
                                    <View style={[styles.verifiedDot, { backgroundColor: accent }]}>
                                        <Ionicons name="checkmark" size={10} color="#fff" />
                                    </View>
                                ) : null}
                            </View>
                        )}

                        <Text style={[styles.name, { color: ink }]} numberOfLines={2}>
                            {profile?.full_name || (loading ? 'Loading…' : 'Student')}
                        </Text>
                        <Text style={[styles.department, { color: muted }]} numberOfLines={1}>
                            {profile?.department || ' '}
                        </Text>
                        {profile?.reg_number ? (
                            <Text style={[styles.reg, { color: muted }]}>{profile.reg_number}</Text>
                        ) : null}
                    </View>

                    <View style={[styles.statsRow, { borderBottomColor: hairline }]}>
                        {stats.map((stat, idx) => (
                            <React.Fragment key={stat.label}>
                                <View style={styles.statItem}>
                                    <Text style={[styles.statValue, { color: ink }]} numberOfLines={1}>
                                        {isInitialLoad && !profile ? '—' : stat.value}
                                    </Text>
                                    <Text style={[styles.statLabel, { color: muted }]}>{stat.label}</Text>
                                </View>
                                {idx < stats.length - 1 ? (
                                    <View style={[styles.statDivider, { backgroundColor: hairline }]} />
                                ) : null}
                            </React.Fragment>
                        ))}
                    </View>

                    <View style={styles.section}>
                        <Text style={[styles.sectionLabel, { color: muted }]}>Personal information</Text>
                        <View style={[styles.sectionBody, { borderColor: hairline }]}>
                            {(isInitialLoad && !profile
                                ? Array.from({ length: 5 }).map((_, i) => ({
                                      label: `s${i}`,
                                      value: '',
                                      icon: 'ellipse-outline' as const,
                                  }))
                                : profileInfo
                            ).map((item, idx, arr) => (
                                <View
                                    key={item.label}
                                    style={[
                                        styles.infoRow,
                                        idx < arr.length - 1 && {
                                            borderBottomWidth: StyleSheet.hairlineWidth,
                                            borderBottomColor: hairline,
                                        },
                                    ]}
                                >
                                    {isInitialLoad && !profile ? (
                                        <Animated.View
                                            style={[
                                                styles.skeletonLine,
                                                {
                                                    backgroundColor: hairline,
                                                    opacity: shimmerOpacity,
                                                    width: 140 + (idx % 3) * 28,
                                                },
                                            ]}
                                        />
                                    ) : (
                                        <>
                                            <Ionicons
                                                name={item.icon}
                                                size={18}
                                                color={muted}
                                                style={styles.infoIcon}
                                            />
                                            <View style={styles.infoText}>
                                                <Text style={[styles.infoLabel, { color: muted }]}>
                                                    {item.label}
                                                </Text>
                                                <Text
                                                    style={[
                                                        styles.infoValue,
                                                        {
                                                            color:
                                                                item.label === 'Face Verification' &&
                                                                item.value === 'Verified'
                                                                    ? accent
                                                                    : ink,
                                                        },
                                                    ]}
                                                >
                                                    {item.value}
                                                </Text>
                                            </View>
                                        </>
                                    )}
                                </View>
                            ))}
                        </View>
                    </View>
                </View>
            </ScrollView>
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
    hero: {
        alignItems: 'center',
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.xl,
        paddingBottom: layout.spacing.lg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        gap: 4,
    },
    avatar: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
        position: 'relative',
    },
    avatarText: {
        fontSize: 24,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.4,
    },
    verifiedDot: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 20,
        height: 20,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#fff',
    },
    name: {
        fontSize: 20,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.3,
        textAlign: 'center',
    },
    department: {
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
        textAlign: 'center',
    },
    reg: {
        marginTop: 2,
        fontSize: 13,
        fontFamily: 'Montserrat_500Medium',
        textAlign: 'center',
    },
    statsRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        paddingVertical: layout.spacing.lg,
        paddingHorizontal: layout.spacing.md,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    statItem: {
        flex: 1,
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 6,
    },
    statValue: {
        fontSize: 15,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.2,
        textAlign: 'center',
    },
    statLabel: {
        fontSize: 11,
        fontFamily: 'Montserrat_500Medium',
        textAlign: 'center',
    },
    statDivider: {
        width: StyleSheet.hairlineWidth,
        alignSelf: 'stretch',
        marginVertical: 2,
    },
    section: {
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.lg,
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
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 12,
        minHeight: 58,
    },
    infoIcon: {
        width: 22,
        textAlign: 'center',
    },
    infoText: {
        flex: 1,
        gap: 2,
    },
    infoLabel: {
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
    },
    infoValue: {
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    skeletonLine: {
        height: 14,
        borderRadius: 7,
    },
});

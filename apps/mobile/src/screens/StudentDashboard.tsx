import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    RefreshControl,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { brandAccent } from '../theme/status';
import { getCurrentUser } from '../services/session';
import { getStudentAttendance, getStudentClasses, getStudentStats } from '../services/data';
import type { Profile, AttendanceLog } from '../lib/supabase';
import { usePendingAttendance } from '../hooks/usePendingAttendance';
import { useNotifications } from '../hooks/useNotifications';
import { AttendanceApi } from '../services/attendance-api';

const CACHE_KEY_DASHBOARD = '@student_dashboard_data';

interface StudentDashboardProps {
    onNavigateToNotifications?: () => void;
    onNavigateToSettings?: () => void;
    onNavigateToFaceSetup?: () => void;
    onNavigateToProfile?: () => void;
    onNavigateToAttendanceHistory?: () => void;
    onNavigateToSchedule?: () => void;
    onNavigateToAllCourses?: () => void;
    onNavigateToSelfAttendance?: (sessionId: string, courseName: string) => void;
    isActive?: boolean;
}

interface AttendanceWithClass extends AttendanceLog {
    classes?: {
        course_code: string;
        title: string;
    } | null;
}

export const StudentDashboard = ({
    onNavigateToNotifications,
    onNavigateToFaceSetup,
    onNavigateToAttendanceHistory,
    onNavigateToSelfAttendance,
}: StudentDashboardProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;
    const [userProfile, setUserProfile] = useState<Profile | null>(null);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [recentAttendance, setRecentAttendance] = useState<AttendanceWithClass[]>([]);
    const [loadingAttendance, setLoadingAttendance] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [totalCourses, setTotalCourses] = useState(0);
    const [overallAttendance, setOverallAttendance] = useState(0);
    const [todayClasses, setTodayClasses] = useState(0);

    const { pendingSessions, formatTimeRemaining, hasPending } = usePendingAttendance(
        userProfile?.id || null
    );
    const { unreadCount: notificationCount } = useNotifications(userProfile?.id || null);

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

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.3, 0.7],
    });

    const loadCachedData = async () => {
        try {
            const currentUser = await getCurrentUser();
            const cacheKey = currentUser
                ? `${CACHE_KEY_DASHBOARD}_${currentUser.id}`
                : CACHE_KEY_DASHBOARD;
            const cachedData = await AsyncStorage.getItem(cacheKey);
            if (cachedData) {
                const parsed = JSON.parse(cachedData);
                setUserProfile(parsed.userProfile);
                setRecentAttendance(parsed.recentAttendance || []);
                setTotalCourses(parsed.totalCourses || 0);
                setOverallAttendance(parsed.overallAttendance || 0);
                setTodayClasses(parsed.todayClasses || 0);
                setLoadingProfile(false);
                setLoadingAttendance(false);
                setIsInitialLoad(false);
            }
            initializeDashboard();
        } catch (error) {
            console.error('Error loading cached dashboard:', error);
            initializeDashboard();
        }
    };

    const initializeDashboard = async (isManualRefresh = false) => {
        try {
            if (isManualRefresh) {
                setRefreshing(true);
            } else if (!userProfile && isInitialLoad) {
                setLoadingProfile(true);
                setLoadingAttendance(true);
            }

            const profile = await getCurrentUser();
            setUserProfile(profile);

            if (profile) {
                const classes = await getStudentClasses(profile.id);
                const classIds = classes.map((c) => c.id);

                if (classIds.length > 0) {
                    await AttendanceApi.processExpiredSessions(classIds, profile.id);
                }

                const [attendance, stats] = await Promise.all([
                    getStudentAttendance(profile.id),
                    getStudentStats(profile.id),
                ]);

                const recentAtt = (attendance as AttendanceWithClass[]).slice(0, 3);
                const coursesCount = classes.length;
                const attPercentage = Math.round(stats.percentage);

                const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
                const forToday = classes.filter(
                    (c) => c.schedule && c.schedule.toLowerCase().includes(today.toLowerCase())
                ).length;

                setRecentAttendance(recentAtt);
                setTotalCourses(coursesCount);
                setOverallAttendance(attPercentage);
                setTodayClasses(forToday);

                const cacheKey = `${CACHE_KEY_DASHBOARD}_${profile.id}`;
                const safeProfile = {
                    id: profile.id,
                    full_name: profile.full_name,
                    email: profile.email,
                    role: profile.role,
                    avatar_url: profile.avatar_url,
                    is_face_registered: profile.is_face_registered,
                };
                await AsyncStorage.setItem(
                    cacheKey,
                    JSON.stringify({
                        userProfile: safeProfile,
                        recentAttendance: recentAtt,
                        totalCourses: coursesCount,
                        overallAttendance: attPercentage,
                        todayClasses: forToday,
                    })
                );
            }
        } catch (error) {
            console.error('Error initializing dashboard:', error);
        } finally {
            setLoadingProfile(false);
            setLoadingAttendance(false);
            setRefreshing(false);
            setIsInitialLoad(false);
        }
    };

    useEffect(() => {
        loadCachedData();
    }, []);

    const onRefresh = () => {
        initializeDashboard(true);
    };

    const formatDate = (dateString: string): string => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    const formatTime = (dateString: string): string => {
        const date = new Date(dateString);
        return date.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        });
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 18) return 'Good Afternoon';
        return 'Good Evening';
    };

    const getFirstName = (fullName: string | null | undefined): string => {
        if (!fullName) return 'Student';
        const nameParts = fullName.trim().split(' ');
        const name = nameParts[0] || 'Student';
        return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    };

    const displayName = getFirstName(userProfile?.full_name);
    const accent = isDark ? brandAccent.dark : brandAccent.light;
    const presentColor = isDark ? '#4ADE80' : '#1F9D5C';
    const lateColor = isDark ? '#FBBF24' : '#C97C06';
    const absentColor = isDark ? '#F87171' : '#DC3E42';
    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const rateColor =
        overallAttendance >= 75
            ? presentColor
            : overallAttendance >= 50
              ? lateColor
              : absentColor;

    // Sheet / page fill must match under the floating tab dock. The dock's
    // safe-area padding is transparent — a black screen root shows as a void.
    const pageFill = sheetBg;

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scrollView, { backgroundColor: pageFill }]}
                contentContainerStyle={{ flexGrow: 1, paddingBottom: 110 + insets.bottom }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        colors={[colors.primary]}
                        tintColor={colors.white}
                    />
                }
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
                    <View style={styles.headerContent}>
                        <View style={styles.headerLeft}>
                            <Text style={[styles.greeting, { color: colors.white }]}>
                                {getGreeting()}
                            </Text>
                            {loadingProfile && isInitialLoad ? (
                                <Animated.View
                                    style={{
                                        width: 180,
                                        height: 32,
                                        backgroundColor: 'rgba(255,255,255,0.2)',
                                        borderRadius: 8,
                                        marginTop: 4,
                                        opacity: shimmerOpacity,
                                    }}
                                />
                            ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Text
                                        style={[styles.name, { color: colors.white }]}
                                        numberOfLines={1}
                                    >
                                        {displayName}
                                    </Text>
                                    {userProfile?.is_face_registered ? (
                                        <Ionicons
                                            name="checkmark-circle"
                                            size={20}
                                            color={accent}
                                        />
                                    ) : null}
                                </View>
                            )}
                        </View>
                        <TouchableOpacity
                            style={styles.notificationButton}
                            onPress={() => onNavigateToNotifications?.()}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="notifications-outline" size={24} color={colors.white} />
                            {notificationCount > 0 ? (
                                <View
                                    style={[
                                        styles.notificationBadge,
                                        {
                                            backgroundColor: '#EF4444',
                                            borderColor: colors.black,
                                        },
                                    ]}
                                >
                                    <Text style={[styles.badgeText, { color: colors.white }]}>
                                        {notificationCount > 9 ? '9+' : notificationCount}
                                    </Text>
                                </View>
                            ) : null}
                        </TouchableOpacity>
                    </View>

                    {loadingProfile && isInitialLoad ? (
                        <View style={styles.headerStats}>
                            <Animated.View
                                style={[styles.sideStatSkeleton, { opacity: shimmerOpacity }]}
                            />
                            <Animated.View
                                style={[styles.rateRingSkeleton, { opacity: shimmerOpacity }]}
                            />
                            <Animated.View
                                style={[styles.sideStatSkeleton, { opacity: shimmerOpacity }]}
                            />
                        </View>
                    ) : userProfile?.is_face_registered ? (
                        <View style={styles.headerStats}>
                            <View style={styles.sideStat}>
                                <Ionicons
                                    name="library-outline"
                                    size={18}
                                    color="rgba(255,255,255,0.7)"
                                />
                                <Text style={styles.sideStatValue}>{totalCourses}</Text>
                                <Text style={styles.sideStatLabel}>Courses</Text>
                            </View>

                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => onNavigateToAttendanceHistory?.()}
                                style={[styles.rateRing, { borderColor: rateColor }]}
                            >
                                <Text style={[styles.rateValue, { color: rateColor }]}>
                                    {overallAttendance}%
                                </Text>
                                <Text style={styles.rateLabel}>Attendance</Text>
                            </TouchableOpacity>

                            <View style={styles.sideStat}>
                                <Ionicons
                                    name="calendar-outline"
                                    size={18}
                                    color="rgba(255,255,255,0.7)"
                                />
                                <Text style={styles.sideStatValue}>{todayClasses}</Text>
                                <Text style={styles.sideStatLabel}>Today</Text>
                            </View>
                        </View>
                    ) : (
                        <View style={styles.faceVerifyContainer}>
                            <TouchableOpacity
                                style={[
                                    styles.faceVerifyButton,
                                    { backgroundColor: 'rgba(255, 255, 255, 0.15)' },
                                ]}
                                onPress={() => onNavigateToFaceSetup?.()}
                                activeOpacity={0.8}
                            >
                                <Ionicons
                                    name="scan-outline"
                                    size={20}
                                    color={colors.white}
                                    style={{ marginRight: 8 }}
                                />
                                <Text
                                    style={[styles.faceVerifyButtonText, { color: colors.white }]}
                                >
                                    VERIFY FACE
                                </Text>
                            </TouchableOpacity>
                            <View style={styles.privacyGuarantee}>
                                <Ionicons
                                    name="lock-closed-outline"
                                    size={12}
                                    color="rgba(255,255,255,0.4)"
                                />
                                <Text style={styles.privacyText}>
                                    Biometrics are encrypted and stored securely.
                                </Text>
                            </View>
                        </View>
                    )}
                </View>

                {hasPending && pendingSessions.length > 0 ? (
                    <View style={styles.pendingBannerContainer}>
                        {pendingSessions.map((session) => (
                            <TouchableOpacity
                                key={session.id}
                                style={[
                                    styles.pendingBanner,
                                    { backgroundColor: colorPalette.frozenLake[500] },
                                ]}
                                onPress={() =>
                                    onNavigateToSelfAttendance?.(
                                        session.id,
                                        session.course_title
                                    )
                                }
                                activeOpacity={0.9}
                            >
                                <View style={styles.pendingBannerContent}>
                                    <View style={styles.pendingBannerInfo}>
                                        <Ionicons name="scan" size={24} color="#fff" />
                                        <View style={styles.pendingBannerText}>
                                            <Text style={styles.pendingBannerTitle}>
                                                Mark Attendance Now
                                            </Text>
                                            <Text style={styles.pendingBannerCourse}>
                                                {session.course_code} - {session.course_title}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.pendingBannerTimer}>
                                        <Text style={styles.pendingTimerText}>
                                            {formatTimeRemaining(session.id)}
                                        </Text>
                                    </View>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                ) : null}

                <View
                    style={[
                        styles.contentSection,
                        {
                            backgroundColor: sheetBg,
                            paddingBottom: Math.max(insets.bottom, layout.spacing.xl),
                            minHeight: layout.window.height * 0.55,
                            flexGrow: 1,
                        },
                    ]}
                >
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
                            Recent Activity
                        </Text>
                        <TouchableOpacity
                            onPress={() => onNavigateToAttendanceHistory?.()}
                            hitSlop={8}
                        >
                            <Text style={[styles.seeAll, { color: accent }]}>See all</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.historyList}>
                        {loadingAttendance && isInitialLoad ? (
                            [1, 2, 3].map((i, idx, arr) => (
                                <Animated.View
                                    key={i}
                                    style={[
                                        styles.historyItem,
                                        idx < arr.length - 1 && {
                                            borderBottomWidth: StyleSheet.hairlineWidth,
                                            borderBottomColor: isDark
                                                ? 'rgba(255,255,255,0.08)'
                                                : 'rgba(0,0,0,0.08)',
                                        },
                                        { opacity: shimmerOpacity },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.historyIconContainer,
                                            {
                                                backgroundColor: isDark
                                                    ? colorPalette.grey[800]
                                                    : colorPalette.grey[100],
                                            },
                                        ]}
                                    />
                                    <View style={styles.historyInfo}>
                                        <View
                                            style={{
                                                width: 100,
                                                height: 14,
                                                borderRadius: 6,
                                                backgroundColor: isDark
                                                    ? colorPalette.grey[700]
                                                    : colorPalette.grey[200],
                                                marginBottom: 6,
                                            }}
                                        />
                                        <View
                                            style={{
                                                width: 150,
                                                height: 12,
                                                borderRadius: 6,
                                                backgroundColor: isDark
                                                    ? colorPalette.grey[700]
                                                    : colorPalette.grey[200],
                                            }}
                                        />
                                    </View>
                                </Animated.View>
                            ))
                        ) : recentAttendance.length === 0 ? (
                            <View style={styles.emptyRecent}>
                                <Ionicons
                                    name="time-outline"
                                    size={28}
                                    color={colors.text.tertiary}
                                />
                                <Text style={{ color: colors.text.secondary, marginTop: 8 }}>
                                    No recent activity
                                </Text>
                            </View>
                        ) : (
                            recentAttendance.map((item, idx) => {
                                const isPresent = item.status === 'present';
                                const isLate = item.status === 'late';
                                const statusColor = isPresent
                                    ? presentColor
                                    : isLate
                                      ? isDark
                                          ? '#FBBF24'
                                          : '#C97C06'
                                      : isDark
                                        ? '#F87171'
                                        : '#DC3E42';
                                const statusBg = isDark
                                    ? 'rgba(255,255,255,0.06)'
                                    : colorPalette.grey[100];

                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        activeOpacity={0.7}
                                        onPress={() => onNavigateToAttendanceHistory?.()}
                                        style={[
                                            styles.historyItem,
                                            idx < recentAttendance.length - 1 && {
                                                borderBottomWidth: StyleSheet.hairlineWidth,
                                                borderBottomColor: isDark
                                                    ? 'rgba(255,255,255,0.08)'
                                                    : 'rgba(0,0,0,0.08)',
                                            },
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.historyIconContainer,
                                                { backgroundColor: statusBg },
                                            ]}
                                        >
                                            <Ionicons
                                                name={
                                                    isPresent
                                                        ? 'checkmark-circle'
                                                        : isLate
                                                          ? 'time'
                                                          : 'close-circle'
                                                }
                                                size={20}
                                                color={statusColor}
                                            />
                                        </View>
                                        <View style={styles.historyInfo}>
                                            <Text
                                                style={[
                                                    styles.historyCourse,
                                                    { color: colors.text.primary },
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {item.classes?.course_code || 'Course'}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.historyDate,
                                                    { color: colors.text.secondary },
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {formatDate(item.timestamp)} •{' '}
                                                {formatTime(item.timestamp)}
                                            </Text>
                                        </View>
                                        <Text
                                            style={[styles.statusText, { color: statusColor }]}
                                        >
                                            {item.status.charAt(0).toUpperCase() +
                                                item.status.slice(1)}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })
                        )}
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
        paddingHorizontal: layout.spacing.xl,
        paddingBottom: layout.spacing.xxl + 8,
        overflow: 'hidden',
    },
    headerContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: layout.spacing.md,
    },
    headerLeft: {
        flex: 1,
    },
    greeting: {
        fontSize: 32,
        fontFamily: 'Montserrat_300Light',
        marginBottom: layout.spacing.xs / 2,
    },
    name: {
        fontSize: 32,
        fontFamily: 'Montserrat_700Bold',
        flexShrink: 1,
    },
    headerStats: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: layout.spacing.lg,
        paddingBottom: layout.spacing.sm,
        paddingHorizontal: 4,
    },
    sideStat: {
        flex: 1,
        alignItems: 'center',
        gap: 6,
    },
    sideStatValue: {
        fontSize: 24,
        fontFamily: 'Montserrat_700Bold',
        color: '#fff',
        letterSpacing: -0.4,
    },
    sideStatLabel: {
        fontSize: 11,
        fontFamily: 'Montserrat_500Medium',
        color: 'rgba(255,255,255,0.55)',
    },
    sideStatSkeleton: {
        flex: 1,
        height: 72,
        marginHorizontal: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    rateRing: {
        width: 148,
        height: 148,
        borderRadius: 74,
        borderWidth: 9,
        backgroundColor: 'rgba(255,255,255,0.04)',
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: 4,
    },
    rateRingSkeleton: {
        width: 148,
        height: 148,
        borderRadius: 74,
        backgroundColor: 'rgba(255,255,255,0.08)',
        marginHorizontal: 4,
    },
    rateValue: {
        fontSize: 36,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -1,
    },
    rateLabel: {
        marginTop: 2,
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
        color: 'rgba(255,255,255,0.55)',
    },
    faceVerifyButton: {
        height: 56,
        borderRadius: 28,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        marginTop: layout.spacing.xl,
        marginBottom: layout.spacing.md,
        paddingHorizontal: layout.spacing.xl,
        gap: layout.spacing.sm,
    },
    faceVerifyButtonText: {
        fontSize: 16,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 1.2,
    },
    contentSection: {
        flex: 1,
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
    },
    scrollView: {
        flex: 1,
    },
    notificationButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    notificationBadge: {
        position: 'absolute',
        top: -2,
        right: -2,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 4,
        borderWidth: 1.5,
        borderColor: '#fff',
    },
    badgeText: {
        fontSize: 10,
        fontFamily: 'Montserrat_700Bold',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: layout.spacing.xxl,
        marginBottom: layout.spacing.sm,
        paddingHorizontal: layout.spacing.xl,
    },
    sectionTitle: {
        fontSize: 18,
        fontFamily: 'Montserrat_600SemiBold',
    },
    seeAll: {
        fontSize: 13,
        fontFamily: 'Montserrat_600SemiBold',
    },
    historyList: {
        paddingHorizontal: layout.spacing.xl,
        paddingBottom: layout.spacing.xl,
    },
    historyItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 12,
    },
    historyIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    historyInfo: {
        flex: 1,
    },
    historyCourse: {
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    historyDate: {
        marginTop: 3,
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
    },
    statusText: {
        fontSize: 13,
        fontFamily: 'Montserrat_600SemiBold',
    },
    emptyRecent: {
        alignItems: 'center',
        paddingVertical: 36,
    },
    faceVerifyContainer: {
        marginTop: layout.spacing.xl,
        marginBottom: layout.spacing.md,
    },
    privacyGuarantee: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: layout.spacing.sm,
        gap: 6,
    },
    privacyText: {
        fontSize: 10,
        fontFamily: 'Montserrat_400Regular',
        color: 'rgba(255, 255, 255, 0.4)',
    },
    pendingBannerContainer: {
        marginHorizontal: layout.spacing.xl,
        marginTop: -layout.spacing.lg,
        marginBottom: layout.spacing.md,
        gap: layout.spacing.sm,
        zIndex: 2,
    },
    pendingBanner: {
        borderRadius: 16,
        overflow: 'hidden',
    },
    pendingBannerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: layout.spacing.md,
    },
    pendingBannerInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: layout.spacing.sm,
    },
    pendingBannerText: {
        flex: 1,
    },
    pendingBannerTitle: {
        fontFamily: 'Montserrat_700Bold',
        fontSize: 14,
        color: '#fff',
    },
    pendingBannerCourse: {
        fontFamily: 'Montserrat_500Medium',
        fontSize: 11,
        color: 'rgba(255,255,255,0.85)',
        marginTop: 2,
    },
    pendingBannerTimer: {
        backgroundColor: 'rgba(0,0,0,0.2)',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
    },
    pendingTimerText: {
        fontFamily: 'Montserrat_700Bold',
        fontSize: 18,
        color: '#fff',
    },
});

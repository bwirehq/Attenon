import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    RefreshControl,
    LayoutAnimation,
    Platform,
    UIManager,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppSymbol } from '../components/AppSymbol';
import { StudentListScreen } from './StudentListScreen';
import { InstructorCoursesScreen } from './InstructorCoursesScreen';
import { InstructorStudentDetailsScreen } from './InstructorStudentDetailsScreen';
import { TakeAttendanceScreen } from './TakeAttendanceScreen';
import { AttendanceMonitorScreen } from './AttendanceMonitorScreen';
import { AttendanceSummaryScreen } from './AttendanceSummaryScreen';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { brandAccent } from '../theme/status';
import { getCurrentUser } from '../services/session';
import {
    getInstructorStats,
    getInstructorRecentSessions,
    InstructorStats,
    RecentSession,
} from '../services/instructor-data';
import { supabase, type Profile } from '../lib/supabase';
import { useActiveSession } from '../hooks/useActiveSession';
import { useNotifications } from '../hooks/useNotifications';
import { AttendanceApi } from '../services/attendance-api';

interface InstructorDashboardProps {
    isActive?: boolean;
    onNavigateToNotifications?: () => void;
    onNavigateToSchedule?: () => void;
    onNavigateToHistory?: () => void;
    onNavigateToSettings?: () => void;
    onCoverShell?: (covered: boolean) => void;
}

if (Platform.OS === 'android') {
    if (UIManager.setLayoutAnimationEnabledExperimental) {
        UIManager.setLayoutAnimationEnabledExperimental(true);
    }
}

type NavItem = {
    id: string;
    symbol: string;
    ionicon: keyof typeof Ionicons.glyphMap;
    label: string;
    hint: string;
    onPress: () => void;
};

export const InstructorDashboard = ({
    isActive = true,
    onNavigateToNotifications,
    onNavigateToSchedule,
    onNavigateToHistory,
    onNavigateToSettings,
    onCoverShell,
}: InstructorDashboardProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const sheetAnim = useRef(new Animated.Value(0)).current;
    const livePulse = useRef(new Animated.Value(1)).current;
    const shimmerAnimation = useRef(new Animated.Value(0)).current;

    const [showStudentList, setShowStudentList] = useState(false);
    const [showMyCourses, setShowMyCourses] = useState(false);
    const [userProfile, setUserProfile] = useState<Profile | null>(null);
    const [stats, setStats] = useState<InstructorStats>({
        todayClasses: 0,
        totalStudents: 0,
        activeCourses: 0,
    });
    const [recentSessions, setRecentSessions] = useState<RecentSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [showTakeAttendance, setShowTakeAttendance] = useState(false);
    const [showMonitor, setShowMonitor] = useState(false);
    const [showSummary, setShowSummary] = useState(false);
    const [completedSessionId, setCompletedSessionId] = useState<string | null>(null);

    const {
        activeSession,
        activeSessions,
        loading: activeSessionsLoading,
        formatTimeRemaining,
        timeRemainingMap,
        sessionExpired,
        clearExpiredSession,
    } = useActiveSession(userProfile?.id || null);
    const [selectedSessionForMonitor, setSelectedSessionForMonitor] = useState<string | null>(
        null
    );

    const { unreadCount: notificationCount } = useNotifications(userProfile?.id || null);

    const animateNav = (action: () => void) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        action();
    };

    const initializeDashboard = async (isManualRefresh = false) => {
        try {
            if (isManualRefresh) setRefreshing(true);
            else setLoading(true);

            const profile = await getCurrentUser();
            setUserProfile(profile);

            if (profile) {
                const [newStats, sessions] = await Promise.all([
                    getInstructorStats(profile.id),
                    getInstructorRecentSessions(profile.id),
                ]);
                setStats(newStats);
                setRecentSessions(sessions);
            }
        } catch (error) {
            console.error('Error initializing instructor dashboard:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        initializeDashboard();
    }, []);

    useEffect(() => {
        Animated.timing(sheetAnim, {
            toValue: 1,
            duration: 420,
            useNativeDriver: true,
        }).start();
    }, [sheetAnim]);

    useEffect(() => {
        const pulse = Animated.loop(
            Animated.sequence([
                Animated.timing(livePulse, {
                    toValue: 0.35,
                    duration: 900,
                    useNativeDriver: true,
                }),
                Animated.timing(livePulse, {
                    toValue: 1,
                    duration: 900,
                    useNativeDriver: true,
                }),
            ])
        );
        pulse.start();
        return () => pulse.stop();
    }, [livePulse]);

    useEffect(() => {
        const shimmer = Animated.loop(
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
        shimmer.start();
        return () => shimmer.stop();
    }, [shimmerAnimation]);

    useEffect(() => {
        if (sessionExpired && !showSummary) {
            const sessionIdToComplete = sessionExpired;

            const handleExpiry = async () => {
                try {
                    console.log(
                        '[Dashboard] Session expired, redirecting to summary:',
                        sessionIdToComplete
                    );

                    const { data: sessionData } = await supabase
                        .from('attendance_sessions')
                        .select('class_id')
                        .eq('id', sessionIdToComplete)
                        .single();

                    const { error: updateError } = await supabase
                        .from('attendance_sessions')
                        .update({
                            is_active: false,
                            ended_at: new Date().toISOString(),
                        })
                        .eq('id', sessionIdToComplete)
                        .eq('is_active', true);

                    if (updateError) {
                        console.error('[Dashboard] Error updating session:', updateError);
                    }

                    if (sessionData?.class_id) {
                        const absentCount = await AttendanceApi.markAbsentStudents(
                            sessionIdToComplete,
                            sessionData.class_id
                        );
                        console.log(`[Dashboard] Marked ${absentCount} students as absent`);
                    }

                    await new Promise((resolve) => setTimeout(resolve, 500));

                    clearExpiredSession();

                    animateNav(() => {
                        setCompletedSessionId(sessionIdToComplete);
                        setShowSummary(true);
                        setShowTakeAttendance(false);
                        setShowMonitor(false);
                        setShowMyCourses(false);
                        setShowStudentList(false);
                    });
                } catch (error) {
                    console.error('[Dashboard] Error handling session expiry:', error);
                }
            };

            void handleExpiry();
        }
    }, [sessionExpired, showSummary, clearExpiredSession]);

    const onRefresh = () => {
        initializeDashboard(true);
    };

    const shellCovered =
        !!selectedStudentId ||
        showStudentList ||
        showMyCourses ||
        showTakeAttendance ||
        showMonitor ||
        (showSummary && !!completedSessionId);

    useEffect(() => {
        onCoverShell?.(isActive && shellCovered);
        return () => onCoverShell?.(false);
    }, [isActive, shellCovered, onCoverShell]);

    if (selectedStudentId) {
        return (
            <InstructorStudentDetailsScreen
                studentId={selectedStudentId}
                onBack={() => animateNav(() => setSelectedStudentId(null))}
            />
        );
    }

    if (showStudentList) {
        return (
            <StudentListScreen
                onBack={() => animateNav(() => setShowStudentList(false))}
                onSelectStudent={(student) =>
                    animateNav(() => setSelectedStudentId(student.id))
                }
            />
        );
    }
    if (showMyCourses) {
        return (
            <InstructorCoursesScreen onBack={() => animateNav(() => setShowMyCourses(false))} />
        );
    }

    if (showTakeAttendance) {
        return (
            <TakeAttendanceScreen
                onBack={() => animateNav(() => setShowTakeAttendance(false))}
                onStartManual={(courseId) => {
                    // TODO: Navigate to manual capture screen
                    console.log('Start manual attendance for course:', courseId);
                }}
                onStartAutomatic={async (courseId, duration) => {
                    const { AttendanceApi: Api } = await import('../services/attendance-api');
                    const result = await Api.startSession(courseId, duration);
                    if (result.success) {
                        console.log('Session started:', result.session_id);
                        animateNav(() => {
                            setShowTakeAttendance(false);
                            setShowMonitor(true);
                        });
                        initializeDashboard(true);
                    } else {
                        console.error('Failed to start session:', result.error);
                    }
                    return result;
                }}
            />
        );
    }

    if (showSummary && completedSessionId) {
        return (
            <AttendanceSummaryScreen
                sessionId={completedSessionId}
                onContinue={() =>
                    animateNav(() => {
                        setShowSummary(false);
                        setCompletedSessionId(null);
                    })
                }
                onTakeAnother={() =>
                    animateNav(() => {
                        setShowSummary(false);
                        setCompletedSessionId(null);
                        setShowTakeAttendance(true);
                    })
                }
            />
        );
    }

    if (showMonitor) {
        const sessionToMonitor = selectedSessionForMonitor
            ? activeSessions.find((s) => s.id === selectedSessionForMonitor)
            : activeSession;

        if (!sessionToMonitor) {
            if (selectedSessionForMonitor && !activeSessionsLoading) {
                return (
                    <AttendanceSummaryScreen
                        sessionId={selectedSessionForMonitor}
                        onContinue={() =>
                            animateNav(() => {
                                setShowMonitor(false);
                                setSelectedSessionForMonitor(null);
                            })
                        }
                        onTakeAnother={() =>
                            animateNav(() => {
                                setShowMonitor(false);
                                setSelectedSessionForMonitor(null);
                                setShowTakeAttendance(true);
                            })
                        }
                    />
                );
            }

            return (
                <View
                    style={[
                        styles.container,
                        {
                            backgroundColor: colors.background,
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: layout.spacing.xl,
                        },
                    ]}
                >
                    <Text style={{ color: colors.text.primary, marginBottom: layout.spacing.lg }}>
                        {activeSessionsLoading
                            ? 'Loading attendance session…'
                            : 'This attendance session is no longer active.'}
                    </Text>
                    <TouchableOpacity
                        onPress={() =>
                            animateNav(() => {
                                setShowMonitor(false);
                                setSelectedSessionForMonitor(null);
                            })
                        }
                        activeOpacity={0.8}
                    >
                        <Text style={{ color: colors.primary, fontWeight: '600' }}>
                            Back to dashboard
                        </Text>
                    </TouchableOpacity>
                </View>
            );
        }

        if (sessionToMonitor) {
            return (
                <AttendanceMonitorScreen
                    sessionId={sessionToMonitor.id}
                    courseName={sessionToMonitor.course_title || 'Unknown Course'}
                    courseCode={sessionToMonitor.course_code || 'N/A'}
                    duration={sessionToMonitor.duration_minutes}
                    expiresAt={sessionToMonitor.expires_at}
                    onBack={() =>
                        animateNav(() => {
                            setShowMonitor(false);
                            setSelectedSessionForMonitor(null);
                        })
                    }
                    onSessionExpired={(sessionId) => {
                        animateNav(() => {
                            setShowMonitor(false);
                            setSelectedSessionForMonitor(null);
                            setCompletedSessionId(sessionId);
                            setShowSummary(true);
                        });
                    }}
                />
            );
        }
    }

    const formatDate = (dateString: string): string => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 18) return 'Good Afternoon';
        return 'Good Evening';
    };

    const getFirstName = (fullName: string | null | undefined): string => {
        if (!fullName) return 'Instructor';
        const name = fullName.trim().split(/\s+/)[0] || 'Instructor';
        return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    };

    const displayName = getFirstName(userProfile?.full_name);
    const accent = isDark ? brandAccent.dark : brandAccent.light;
    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const iconWell = isDark ? colorPalette.grey[800] : colorPalette.grey[50];
    const visibleLiveSessions = activeSessions.filter(
        (session) => (timeRemainingMap[session.id] || 0) > 0
    );
    const hasLive = visibleLiveSessions.length > 0;

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.7],
    });

    const navItems: NavItem[] = [
        {
            id: 'students',
            symbol: 'person.2',
            ionicon: 'people-outline',
            label: 'Students',
            hint: 'Roster & profiles',
            onPress: () => animateNav(() => setShowStudentList(true)),
        },
        {
            id: 'courses',
            symbol: 'books.vertical',
            ionicon: 'library-outline',
            label: 'Courses',
            hint: 'Your classes',
            onPress: () => animateNav(() => setShowMyCourses(true)),
        },
        {
            id: 'schedule',
            symbol: 'calendar',
            ionicon: 'calendar-outline',
            label: 'Schedule',
            hint: 'Week ahead',
            onPress: () => onNavigateToSchedule?.(),
        },
        {
            id: 'settings',
            symbol: 'gearshape',
            ionicon: 'settings-outline',
            label: 'Settings',
            hint: 'Account & app',
            onPress: () => onNavigateToSettings?.(),
        },
    ];

    const openRecentSession = (session: RecentSession) => {
        if (session.is_active) {
            setSelectedSessionForMonitor(session.id);
            animateNav(() => setShowMonitor(true));
            return;
        }
        animateNav(() => {
            setCompletedSessionId(session.id);
            setShowSummary(true);
        });
    };

    const sheetStyle = {
        opacity: sheetAnim,
        transform: [
            {
                translateY: sheetAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [36, 0],
                }),
            },
        ],
    };

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scrollView, { backgroundColor: colors.black }]}
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingBottom: 110 + insets.bottom,
                }}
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
                            <Text style={styles.greeting}>{getGreeting()}</Text>
                            {loading ? (
                                <Animated.View
                                    style={[styles.nameSkeleton, { opacity: shimmerOpacity }]}
                                />
                            ) : (
                                <Text style={styles.name} numberOfLines={1}>
                                    {displayName}
                                </Text>
                            )}
                        </View>

                        <TouchableOpacity
                            style={styles.notificationButton}
                            onPress={() => onNavigateToNotifications?.()}
                            activeOpacity={0.7}
                        >
                            <AppSymbol
                                name="bell"
                                size={22}
                                tintColor="#FFFFFF"
                                weight="medium"
                                fallback={
                                    <Ionicons
                                        name="notifications-outline"
                                        size={22}
                                        color={colors.white}
                                    />
                                }
                            />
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
                                    <Text style={styles.badgeText}>
                                        {notificationCount > 99 ? '99+' : notificationCount}
                                    </Text>
                                </View>
                            ) : null}
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={styles.headerStats}>
                            <Animated.View
                                style={[styles.sideStatSkeleton, { opacity: shimmerOpacity }]}
                            />
                            <Animated.View
                                style={[styles.todaySkeleton, { opacity: shimmerOpacity }]}
                            />
                            <Animated.View
                                style={[styles.sideStatSkeleton, { opacity: shimmerOpacity }]}
                            />
                        </View>
                    ) : (
                        <View style={styles.headerStats}>
                            <View style={styles.sideStat}>
                                <Text style={styles.sideStatValue}>{stats.totalStudents}</Text>
                                <Text style={styles.sideStatLabel}>Students</Text>
                            </View>

                            <View style={styles.todayHero}>
                                <Text style={styles.todayValue}>{stats.todayClasses}</Text>
                                <Text style={styles.todayLabel}>Today</Text>
                            </View>

                            <View style={styles.sideStat}>
                                <Text style={styles.sideStatValue}>{stats.activeCourses}</Text>
                                <Text style={styles.sideStatLabel}>Courses</Text>
                            </View>
                        </View>
                    )}
                </View>

                {hasLive ? (
                    <View style={styles.liveBannerContainer}>
                        {visibleLiveSessions.map((session, index) => (
                            <TouchableOpacity
                                key={session.id}
                                style={[
                                    styles.liveBanner,
                                    {
                                        backgroundColor:
                                            index === 0
                                                ? colorPalette.frozenLake[600]
                                                : colorPalette.frozenLake[500],
                                    },
                                ]}
                                onPress={() => {
                                    setSelectedSessionForMonitor(session.id);
                                    animateNav(() => setShowMonitor(true));
                                }}
                                activeOpacity={0.9}
                            >
                                <View style={styles.liveContent}>
                                    <View style={styles.liveInfo}>
                                        <Animated.View
                                            style={[styles.liveDot, { opacity: livePulse }]}
                                        />
                                        <View style={styles.liveText}>
                                            <Text style={styles.liveTitle}>
                                                {visibleLiveSessions.length > 1
                                                    ? `Live · ${index + 1} of ${visibleLiveSessions.length}`
                                                    : 'Session live'}
                                            </Text>
                                            <Text style={styles.liveCourse} numberOfLines={1}>
                                                {session.course_code} — {session.course_title}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.liveTimer}>
                                        <Text style={styles.timerText}>
                                            {formatTimeRemaining(session.id)}
                                        </Text>
                                        <AppSymbol
                                            name="chevron.right"
                                            size={12}
                                            tintColor="#FFFFFF"
                                            weight="bold"
                                            fallback={
                                                <Ionicons
                                                    name="chevron-forward"
                                                    size={14}
                                                    color="#fff"
                                                />
                                            }
                                        />
                                    </View>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                ) : null}

                <Animated.View
                    style={[
                        styles.contentSection,
                        sheetStyle,
                        {
                            backgroundColor: sheetBg,
                            paddingBottom:
                                Math.max(insets.bottom, layout.spacing.xl) + layout.spacing.md,
                            minHeight: layout.window.height * 0.55,
                        },
                    ]}
                >
                    <TouchableOpacity
                        style={[
                            styles.primaryCta,
                            {
                                backgroundColor: isDark ? colorPalette.grey[100] : colors.black,
                                marginTop: hasLive ? layout.spacing.md : layout.spacing.xl,
                            },
                        ]}
                        onPress={() => animateNav(() => setShowTakeAttendance(true))}
                        activeOpacity={0.85}
                    >
                        <AppSymbol
                            name="viewfinder"
                            size={20}
                            tintColor={isDark ? colors.black : colors.white}
                            weight="semibold"
                            fallback={
                                <Ionicons
                                    name="scan-outline"
                                    size={20}
                                    color={isDark ? colors.black : colors.white}
                                />
                            }
                        />
                        <Text
                            style={[
                                styles.primaryCtaText,
                                { color: isDark ? colors.black : colors.white },
                            ]}
                        >
                            Take Attendance
                        </Text>
                    </TouchableOpacity>

                    <View style={styles.navList}>
                        {navItems.map((item, idx) => (
                            <TouchableOpacity
                                key={item.id}
                                style={[
                                    styles.navRow,
                                    idx < navItems.length - 1 && {
                                        borderBottomWidth: StyleSheet.hairlineWidth,
                                        borderBottomColor: hairline,
                                    },
                                ]}
                                onPress={item.onPress}
                                activeOpacity={0.7}
                            >
                                <View
                                    style={[styles.navIconWell, { backgroundColor: iconWell }]}
                                >
                                    <AppSymbol
                                        name={item.symbol}
                                        size={18}
                                        tintColor={accent}
                                        weight="medium"
                                        fallback={
                                            <Ionicons
                                                name={item.ionicon}
                                                size={18}
                                                color={accent}
                                            />
                                        }
                                    />
                                </View>
                                <View style={styles.navCopy}>
                                    <Text
                                        style={[styles.navLabel, { color: colors.text.primary }]}
                                    >
                                        {item.label}
                                    </Text>
                                    <Text
                                        style={[styles.navHint, { color: colors.text.tertiary }]}
                                    >
                                        {item.hint}
                                    </Text>
                                </View>
                                <AppSymbol
                                    name="chevron.right"
                                    size={14}
                                    tintColor={colors.text.tertiary}
                                    weight="semibold"
                                    fallback={
                                        <Ionicons
                                            name="chevron-forward"
                                            size={16}
                                            color={colors.text.tertiary}
                                        />
                                    }
                                />
                            </TouchableOpacity>
                        ))}
                    </View>

                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: colors.text.primary }]}>
                            Recent Sessions
                        </Text>
                        <TouchableOpacity
                            onPress={() => onNavigateToHistory?.()}
                            hitSlop={8}
                            activeOpacity={0.7}
                        >
                            <Text style={[styles.seeAll, { color: accent }]}>See all</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.historyList}>
                        {loading ? (
                            [1, 2, 3].map((i, idx, arr) => (
                                <Animated.View
                                    key={i}
                                    style={[
                                        styles.historyItem,
                                        idx < arr.length - 1 && {
                                            borderBottomWidth: StyleSheet.hairlineWidth,
                                            borderBottomColor: hairline,
                                        },
                                        { opacity: shimmerOpacity },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.historyIconContainer,
                                            { backgroundColor: iconWell },
                                        ]}
                                    />
                                    <View style={styles.historyInfo}>
                                        <View
                                            style={[
                                                styles.shimmerBar,
                                                {
                                                    width: 120,
                                                    height: 14,
                                                    backgroundColor: isDark
                                                        ? colorPalette.grey[700]
                                                        : colorPalette.grey[200],
                                                },
                                            ]}
                                        />
                                        <View
                                            style={[
                                                styles.shimmerBar,
                                                {
                                                    width: 160,
                                                    height: 12,
                                                    marginTop: 6,
                                                    backgroundColor: isDark
                                                        ? colorPalette.grey[700]
                                                        : colorPalette.grey[200],
                                                },
                                            ]}
                                        />
                                    </View>
                                </Animated.View>
                            ))
                        ) : recentSessions.length === 0 ? (
                            <View style={styles.emptyRecent}>
                                <AppSymbol
                                    name="clock"
                                    size={28}
                                    tintColor={colors.text.tertiary}
                                    weight="regular"
                                    fallback={
                                        <Ionicons
                                            name="time-outline"
                                            size={28}
                                            color={colors.text.tertiary}
                                        />
                                    }
                                />
                                <Text
                                    style={[
                                        styles.emptyRecentText,
                                        { color: colors.text.secondary },
                                    ]}
                                >
                                    No recent sessions
                                </Text>
                            </View>
                        ) : (
                            recentSessions.map((session, idx) => {
                                const isLive = session.is_active;
                                return (
                                    <TouchableOpacity
                                        key={session.id}
                                        style={[
                                            styles.historyItem,
                                            idx < recentSessions.length - 1 && {
                                                borderBottomWidth: StyleSheet.hairlineWidth,
                                                borderBottomColor: hairline,
                                            },
                                        ]}
                                        onPress={() => openRecentSession(session)}
                                        activeOpacity={0.75}
                                    >
                                        <View
                                            style={[
                                                styles.historyIconContainer,
                                                {
                                                    backgroundColor: isLive
                                                        ? isDark
                                                            ? brandAccent.softDark
                                                            : brandAccent.softLight
                                                        : iconWell,
                                                },
                                            ]}
                                        >
                                            <AppSymbol
                                                name={
                                                    isLive
                                                        ? 'dot.radiowaves.left.right'
                                                        : 'checkmark.circle'
                                                }
                                                size={18}
                                                tintColor={
                                                    isLive ? accent : colors.text.secondary
                                                }
                                                weight="medium"
                                                fallback={
                                                    <Ionicons
                                                        name={
                                                            isLive
                                                                ? 'radio'
                                                                : 'checkmark-circle-outline'
                                                        }
                                                        size={18}
                                                        color={
                                                            isLive
                                                                ? accent
                                                                : colors.text.secondary
                                                        }
                                                    />
                                                }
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
                                                {session.class_title}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.historyMeta,
                                                    { color: colors.text.secondary },
                                                ]}
                                            >
                                                {session.course_code} ·{' '}
                                                {formatDate(session.started_at)}
                                            </Text>
                                        </View>
                                        <Text
                                            style={[
                                                styles.statusText,
                                                {
                                                    color: isLive
                                                        ? accent
                                                        : colors.text.tertiary,
                                                },
                                            ]}
                                        >
                                            {isLive ? 'LIVE' : 'ENDED'}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
                </Animated.View>
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollView: {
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
        paddingRight: layout.spacing.md,
    },
    greeting: {
        fontSize: 32,
        fontFamily: 'Montserrat_300Light',
        color: '#FFFFFF',
        marginBottom: layout.spacing.xs / 2,
    },
    name: {
        fontSize: 32,
        fontFamily: 'Montserrat_700Bold',
        color: '#FFFFFF',
        letterSpacing: -0.4,
    },
    nameSkeleton: {
        width: 160,
        height: 32,
        borderRadius: 8,
        backgroundColor: 'rgba(255,255,255,0.15)',
        marginTop: 4,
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
    },
    badgeText: {
        fontSize: 10,
        fontFamily: 'Montserrat_700Bold',
        color: '#FFFFFF',
    },
    headerStats: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: layout.spacing.xl,
        paddingBottom: layout.spacing.sm,
        paddingHorizontal: 4,
    },
    sideStat: {
        flex: 1,
        alignItems: 'center',
        gap: 4,
    },
    sideStatValue: {
        fontSize: 22,
        fontFamily: 'Montserrat_700Bold',
        color: '#FFFFFF',
        letterSpacing: -0.4,
    },
    sideStatLabel: {
        fontSize: 11,
        fontFamily: 'Montserrat_500Medium',
        color: 'rgba(255,255,255,0.55)',
    },
    sideStatSkeleton: {
        flex: 1,
        height: 56,
        marginHorizontal: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.08)',
    },
    todayHero: {
        width: 120,
        height: 120,
        borderRadius: 60,
        borderWidth: 8,
        borderColor: 'rgba(255,255,255,0.18)',
        backgroundColor: 'rgba(255,255,255,0.04)',
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: 4,
    },
    todaySkeleton: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: 'rgba(255,255,255,0.08)',
        marginHorizontal: 4,
    },
    todayValue: {
        fontSize: 40,
        fontFamily: 'Montserrat_700Bold',
        color: '#FFFFFF',
        letterSpacing: -1,
    },
    todayLabel: {
        marginTop: 2,
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
        color: 'rgba(255,255,255,0.55)',
    },
    liveBannerContainer: {
        marginHorizontal: layout.spacing.xl,
        marginTop: -layout.spacing.lg,
        marginBottom: layout.spacing.sm,
        gap: layout.spacing.sm,
        zIndex: 2,
    },
    liveBanner: {
        borderRadius: 16,
        overflow: 'hidden',
    },
    liveContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: layout.spacing.md,
        paddingHorizontal: layout.spacing.md,
        gap: layout.spacing.sm,
    },
    liveInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: layout.spacing.sm,
    },
    liveDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#FFFFFF',
    },
    liveText: {
        flex: 1,
    },
    liveTitle: {
        fontFamily: 'Montserrat_700Bold',
        fontSize: 13,
        color: '#FFFFFF',
        letterSpacing: 0.2,
    },
    liveCourse: {
        fontFamily: 'Montserrat_500Medium',
        fontSize: 12,
        color: 'rgba(255,255,255,0.85)',
        marginTop: 2,
    },
    liveTimer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(0,0,0,0.22)',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
    },
    timerText: {
        fontFamily: 'Montserrat_700Bold',
        fontSize: 15,
        color: '#FFFFFF',
        fontVariant: ['tabular-nums'],
    },
    contentSection: {
        flex: 1,
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
        paddingHorizontal: layout.spacing.xl,
    },
    primaryCta: {
        height: layout.screen.actionButtonHeight,
        borderRadius: layout.screen.actionButtonRadius,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        marginBottom: layout.spacing.lg,
    },
    primaryCtaText: {
        fontSize: 15,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
    },
    navList: {
        marginBottom: layout.spacing.lg,
    },
    navRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 12,
    },
    navIconWell: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    navCopy: {
        flex: 1,
    },
    navLabel: {
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    navHint: {
        marginTop: 2,
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: layout.spacing.sm,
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
        paddingBottom: layout.spacing.md,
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
        fontFamily: 'Montserrat_600SemiBold',
        fontSize: 15,
        letterSpacing: -0.2,
    },
    historyMeta: {
        marginTop: 3,
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
    },
    statusText: {
        fontSize: 11,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 0.6,
    },
    emptyRecent: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 36,
    },
    emptyRecentText: {
        marginTop: 8,
        fontFamily: 'Montserrat_500Medium',
        fontSize: 14,
    },
    shimmerBar: {
        borderRadius: 6,
    },
});

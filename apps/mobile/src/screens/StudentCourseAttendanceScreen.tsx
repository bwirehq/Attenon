import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Pressable,
    ScrollView,
    RefreshControl,
    BackHandler,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { attendanceStatusLabel, attendanceStatusVisual, brandAccent } from '../theme/status';
import { getCurrentUser } from '../services/session';
import { supabase } from '../lib/supabase';
import type { Class } from '../lib/supabase';

interface AttendanceRecord {
    id: string;
    status: 'present' | 'late' | 'absent';
    timestamp: string;
    session_id: string;
}

interface CourseStats {
    total: number;
    present: number;
    late: number;
    absent: number;
    percentage: number;
}

type DetailTab = 'overview' | 'history';

interface StudentCourseAttendanceScreenProps {
    course: Class;
    onBack: () => void;
}

export const StudentCourseAttendanceScreen = ({
    course,
    onBack,
}: StudentCourseAttendanceScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;
    const filterX = useRef(new Animated.Value(0)).current;
    const [filterTrackWidth, setFilterTrackWidth] = useState(0);

    const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
    const [stats, setStats] = useState<CourseStats>({
        total: 0,
        present: 0,
        late: 0,
        absent: 0,
        percentage: 0,
    });
    const [loading, setLoading] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [tab, setTab] = useState<DetailTab>('overview');

    const tabs: { id: DetailTab; label: string }[] = [
        { id: 'overview', label: 'Overview' },
        { id: 'history', label: 'History' },
    ];
    const tabIndex = Math.max(0, tabs.findIndex((t) => t.id === tab));

    const CACHE_KEY = `@course_attendance_${course.id}`;

    useEffect(() => {
        const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
            onBack();
            return true;
        });
        return () => backHandler.remove();
    }, [onBack]);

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
        if (filterTrackWidth <= 0) return;
        const slot = filterTrackWidth / tabs.length;
        Animated.spring(filterX, {
            toValue: tabIndex * slot,
            useNativeDriver: true,
            damping: 20,
            stiffness: 260,
            mass: 0.75,
        }).start();
    }, [tabIndex, filterTrackWidth, filterX, tabs.length]);

    const loadCachedData = async () => {
        try {
            const cached = await AsyncStorage.getItem(CACHE_KEY);
            if (cached) {
                const parsed = JSON.parse(cached);
                setAttendance(parsed.attendance || []);
                setStats(
                    parsed.stats || { total: 0, present: 0, late: 0, absent: 0, percentage: 0 }
                );
                setLoading(false);
                setIsInitialLoad(false);
            }
            fetchAttendance();
        } catch (error) {
            console.error('Error loading cached attendance:', error);
            fetchAttendance();
        }
    };

    const fetchAttendance = async () => {
        try {
            const user = await getCurrentUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('attendance_logs')
                .select('id, status, timestamp, session_id')
                .eq('student_id', user.id)
                .eq('class_id', course.id)
                .order('timestamp', { ascending: false });

            if (error) {
                console.error('Error fetching course attendance:', error);
                return;
            }

            const records = data || [];
            setAttendance(records);

            const total = records.length;
            const present = records.filter((r) => r.status === 'present').length;
            const late = records.filter((r) => r.status === 'late').length;
            const absent = records.filter((r) => r.status === 'absent').length;
            const percentage =
                total > 0 ? Math.round(((present + late) / total) * 100) : 0;

            const newStats = { total, present, late, absent, percentage };
            setStats(newStats);

            await AsyncStorage.setItem(
                CACHE_KEY,
                JSON.stringify({
                    attendance: records,
                    stats: newStats,
                })
            );
        } catch (error) {
            console.error('Error fetching attendance:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setIsInitialLoad(false);
        }
    };

    useEffect(() => {
        loadCachedData();
    }, [course.id]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchAttendance();
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
        });
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
        });
    };

    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const accent = isDark ? brandAccent.dark : brandAccent.light;

    const presentColor = isDark ? '#4ADE80' : '#1F9D5C';
    const lateColor = isDark ? '#FBBF24' : '#C97C06';
    const absentColor = isDark ? '#F87171' : '#DC3E42';

    const rateColor = () => {
        if (stats.total === 0) return muted;
        if (stats.percentage >= 75) return presentColor;
        if (stats.percentage >= 50) return lateColor;
        return absentColor;
    };

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.7],
    });

    const ringColor = rateColor();

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scroll, { backgroundColor: pageFill }]}
                contentContainerStyle={{
                    paddingBottom: insets.bottom + layout.spacing.xl,
                    flexGrow: 1,
                }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor="#fff"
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
                    <View style={styles.headerRow}>
                        <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                            <Ionicons name="chevron-back" size={22} color="#fff" />
                        </TouchableOpacity>
                        <View style={styles.headerCenter}>
                            <Text style={[styles.headerCode, { color: accent }]} numberOfLines={1}>
                                {course.course_code}
                            </Text>
                            <Text style={styles.headerTitle} numberOfLines={1}>
                                {course.title}
                            </Text>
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
            <View
                style={[
                    styles.filterTrack,
                    {
                        backgroundColor: isDark ? colorPalette.grey[900] : colorPalette.grey[100],
                        borderColor: hairline,
                    },
                ]}
                onLayout={(e) => setFilterTrackWidth(e.nativeEvent.layout.width)}
            >
                {filterTrackWidth > 0 ? (
                    <Animated.View
                        style={[
                            styles.filterThumb,
                            {
                                width: filterTrackWidth / tabs.length - 4,
                                backgroundColor: colors.black,
                                transform: [{ translateX: Animated.add(filterX, 2) }],
                            },
                        ]}
                    />
                ) : null}
                {tabs.map((t) => {
                    const selected = tab === t.id;
                    return (
                        <Pressable
                            key={t.id}
                            onPress={() => setTab(t.id)}
                            style={styles.filterItem}
                            accessibilityRole="tab"
                            accessibilityState={{ selected }}
                        >
                            <Text
                                style={[
                                    styles.filterLabel,
                                    {
                                        color: selected ? '#fff' : muted,
                                        fontFamily: selected
                                            ? 'Montserrat_700Bold'
                                            : 'Montserrat_500Medium',
                                    },
                                ]}
                            >
                                {t.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
                {tab === 'overview' ? (
                    <View style={styles.overview}>
                        {isInitialLoad && loading ? (
                            <Animated.View
                                style={[
                                    styles.ring,
                                    {
                                        borderColor: hairline,
                                        backgroundColor: hairline,
                                        opacity: shimmerOpacity,
                                    },
                                ]}
                            />
                        ) : (
                            <View
                                style={[
                                    styles.ring,
                                    {
                                        borderColor: ringColor,
                                        backgroundColor: isDark
                                            ? 'rgba(255,255,255,0.04)'
                                            : colorPalette.grey[50],
                                    },
                                ]}
                            >
                                <Text style={[styles.ringPercent, { color: ringColor }]}>
                                    {stats.total > 0 ? `${stats.percentage}%` : '—'}
                                </Text>
                                <Text style={[styles.ringCaption, { color: muted }]}>Attendance</Text>
                            </View>
                        )}

                        <Text style={[styles.rateLabel, { color: muted }]}>Attendance rate</Text>

                        <View style={[styles.statsRow, { borderColor: hairline }]}>
                            <View style={styles.statItem}>
                                <Text style={[styles.statValue, { color: presentColor }]}>
                                    {stats.present}
                                </Text>
                                <Text style={[styles.statLabel, { color: muted }]}>Present</Text>
                            </View>
                            <View style={[styles.statDivider, { backgroundColor: hairline }]} />
                            <View style={styles.statItem}>
                                <Text style={[styles.statValue, { color: lateColor }]}>
                                    {stats.late}
                                </Text>
                                <Text style={[styles.statLabel, { color: muted }]}>Late</Text>
                            </View>
                            <View style={[styles.statDivider, { backgroundColor: hairline }]} />
                            <View style={styles.statItem}>
                                <Text style={[styles.statValue, { color: absentColor }]}>
                                    {stats.absent}
                                </Text>
                                <Text style={[styles.statLabel, { color: muted }]}>Absent</Text>
                            </View>
                        </View>

                        {stats.total > 0 ? (
                            <TouchableOpacity
                                style={[styles.historyJump, { borderColor: hairline }]}
                                onPress={() => setTab('history')}
                                activeOpacity={0.75}
                            >
                                <Text style={[styles.historyJumpText, { color: ink }]}>
                                    View {stats.total} session{stats.total === 1 ? '' : 's'}
                                </Text>
                                <Ionicons name="chevron-forward" size={16} color={muted} />
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : isInitialLoad && loading ? (
                    [1, 2, 3].map((i) => (
                        <Animated.View
                            key={i}
                            style={[
                                styles.row,
                                {
                                    borderBottomColor: hairline,
                                    borderBottomWidth: StyleSheet.hairlineWidth,
                                    opacity: shimmerOpacity,
                                },
                            ]}
                        >
                            <View style={[styles.skeletonTime, { backgroundColor: hairline }]} />
                            <View style={[styles.accentBar, { backgroundColor: hairline }]} />
                            <View style={[styles.skeletonMain, { backgroundColor: hairline }]} />
                        </Animated.View>
                    ))
                ) : attendance.length === 0 ? (
                    <View style={styles.empty}>
                        <Text style={[styles.emptyTitle, { color: ink }]}>No records yet</Text>
                        <Text style={[styles.emptyBody, { color: muted }]}>
                            Attendance for this course will show up here
                        </Text>
                    </View>
                ) : (
                    <>
                        <Text style={[styles.sectionLabel, { color: muted }]}>
                            Sessions · {stats.total}
                        </Text>
                        {attendance.map((record, idx) => {
                            const visual = attendanceStatusVisual(record.status, isDark);
                            return (
                                <View
                                    key={record.id}
                                    style={[
                                        styles.row,
                                        idx < attendance.length - 1 && {
                                            borderBottomWidth: StyleSheet.hairlineWidth,
                                            borderBottomColor: hairline,
                                        },
                                    ]}
                                >
                                    <View style={styles.timeCol}>
                                        <Text style={[styles.timeText, { color: muted }]}>
                                            {formatTime(record.timestamp)}
                                        </Text>
                                    </View>
                                    <View
                                        style={[styles.accentBar, { backgroundColor: visual.bar }]}
                                    />
                                    <View style={styles.rowMain}>
                                        <View style={styles.rowTop}>
                                            <Text
                                                style={[styles.rowTitle, { color: ink }]}
                                                numberOfLines={1}
                                            >
                                                {formatDate(record.timestamp)}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.statusText,
                                                    {
                                                        color: visual.label,
                                                        fontFamily:
                                                            visual.weight === 'bold'
                                                                ? 'Montserrat_700Bold'
                                                                : visual.weight === 'semibold'
                                                                  ? 'Montserrat_600SemiBold'
                                                                  : 'Montserrat_500Medium',
                                                    },
                                                ]}
                                            >
                                                {attendanceStatusLabel(record.status)}
                                            </Text>
                                        </View>
                                    </View>
                                </View>
                            );
                        })}
                    </>
                )}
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
        paddingHorizontal: 4,
    },
    headerCode: {
        fontSize: 12,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: 0.2,
    },
    headerTitle: {
        marginTop: 2,
        fontSize: 15,
        fontFamily: 'Montserrat_700Bold',
        color: '#fff',
        letterSpacing: -0.2,
    },
    sheet: {
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
        paddingBottom: layout.spacing.lg,
        paddingTop: layout.spacing.sm,
    },
    filterTrack: {
        marginHorizontal: layout.spacing.lg,
        marginTop: layout.spacing.md,
        marginBottom: layout.spacing.sm,
        height: 44,
        borderRadius: 999,
        borderWidth: StyleSheet.hairlineWidth,
        flexDirection: 'row',
        position: 'relative',
        overflow: 'hidden',
    },
    filterThumb: {
        position: 'absolute',
        top: 2,
        bottom: 2,
        left: 0,
        borderRadius: 999,
    },
    filterItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1,
    },
    filterLabel: {
        fontSize: 13,
        letterSpacing: -0.1,
    },
    scroll: {
        flex: 1,
    },
    overview: {
        alignItems: 'center',
        paddingTop: 36,
        paddingHorizontal: layout.spacing.lg,
        paddingBottom: layout.spacing.xl,
    },
    ring: {
        width: 200,
        height: 200,
        borderRadius: 100,
        borderWidth: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ringPercent: {
        fontSize: 52,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -1.5,
    },
    ringCaption: {
        marginTop: 2,
        fontSize: 14,
        fontFamily: 'Montserrat_500Medium',
    },
    rateLabel: {
        marginTop: layout.spacing.lg,
        fontSize: 13,
        fontFamily: 'Montserrat_500Medium',
    },
    statsRow: {
        flexDirection: 'row',
        alignItems: 'stretch',
        alignSelf: 'stretch',
        marginTop: layout.spacing.xl,
        paddingVertical: layout.spacing.lg,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    statItem: {
        flex: 1,
        alignItems: 'center',
        gap: 4,
    },
    statValue: {
        fontSize: 24,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.4,
    },
    statLabel: {
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
    },
    statDivider: {
        width: StyleSheet.hairlineWidth,
        alignSelf: 'stretch',
        marginVertical: 4,
    },
    historyJump: {
        marginTop: layout.spacing.xl,
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
    },
    historyJumpText: {
        fontSize: 14,
        fontFamily: 'Montserrat_600SemiBold',
    },
    sectionLabel: {
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.md,
        paddingBottom: layout.spacing.sm,
        fontSize: 12,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: 14,
        paddingHorizontal: layout.spacing.lg,
        gap: 12,
    },
    timeCol: {
        width: 58,
        paddingTop: 2,
    },
    timeText: {
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
    },
    accentBar: {
        width: 3,
        borderRadius: 2,
        alignSelf: 'stretch',
        minHeight: 28,
        marginTop: 2,
    },
    rowMain: {
        flex: 1,
    },
    rowTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    rowTitle: {
        flex: 1,
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    statusText: {
        fontSize: 13,
        letterSpacing: -0.1,
    },
    empty: {
        alignItems: 'center',
        paddingVertical: 64,
        paddingHorizontal: layout.spacing.xl,
        gap: 8,
    },
    emptyTitle: {
        fontSize: 16,
        fontFamily: 'Montserrat_600SemiBold',
        textAlign: 'center',
    },
    emptyBody: {
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
        textAlign: 'center',
    },
    skeletonTime: {
        width: 48,
        height: 12,
        borderRadius: 6,
    },
    skeletonMain: {
        flex: 1,
        height: 14,
        borderRadius: 7,
        marginTop: 2,
    },
});

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Pressable,
    RefreshControl,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppSymbol } from '../components/AppSymbol';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { attendanceStatusLabel, attendanceStatusVisual, brandAccent } from '../theme/status';
import { getCurrentUser } from '../services/session';
import { getStudentAttendance } from '../services/data';
import type { AttendanceLog } from '../lib/supabase';

const CACHE_KEY_ATTENDANCE = '@student_attendance_history';

type StatusFilter = 'all' | 'present' | 'late' | 'absent';

interface AttendanceHistoryScreenProps {
    onBack?: () => void;
    hideBack?: boolean;
}

interface AttendanceWithClass extends AttendanceLog {
    classes: {
        course_code: string;
        title: string;
    } | null;
}

/**
 * Agenda-style attendance history — matches Schedule language:
 * compact summary strip, native-feeling filters, list rows (no fat cards).
 */
export const AttendanceHistoryScreen = ({ onBack, hideBack }: AttendanceHistoryScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;
    const filterX = useRef(new Animated.Value(0)).current;
    const [filterTrackWidth, setFilterTrackWidth] = useState(0);
    const [attendanceLogs, setAttendanceLogs] = useState<AttendanceWithClass[]>([]);
    const [loading, setLoading] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<StatusFilter>('all');

    const filters: { id: StatusFilter; label: string }[] = [
        { id: 'all', label: 'All' },
        { id: 'present', label: 'Present' },
        { id: 'late', label: 'Late' },
        { id: 'absent', label: 'Absent' },
    ];
    const filterIndex = Math.max(0, filters.findIndex((f) => f.id === filter));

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

    useEffect(() => {
        if (filterTrackWidth <= 0) return;
        const slot = filterTrackWidth / filters.length;
        Animated.spring(filterX, {
            toValue: filterIndex * slot,
            useNativeDriver: true,
            damping: 20,
            stiffness: 260,
            mass: 0.75,
        }).start();
    }, [filterIndex, filterTrackWidth, filterX, filters.length]);

    const loadCachedData = async () => {
        try {
            const cachedData = await AsyncStorage.getItem(CACHE_KEY_ATTENDANCE);
            if (cachedData) {
                setAttendanceLogs(JSON.parse(cachedData));
                setLoading(false);
                setIsInitialLoad(false);
            }
            loadAttendanceData();
        } catch (error) {
            console.error('Error loading cached attendance:', error);
            loadAttendanceData();
        }
    };

    const loadAttendanceData = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else if (isInitialLoad) setLoading(true);

            const user = await getCurrentUser();
            if (!user) {
                setLoading(false);
                setRefreshing(false);
                setIsInitialLoad(false);
                return;
            }

            const logs = await getStudentAttendance(user.id);
            setAttendanceLogs(logs as AttendanceWithClass[]);
            await AsyncStorage.setItem(CACHE_KEY_ATTENDANCE, JSON.stringify(logs));
        } catch (error) {
            console.error('Error loading attendance data:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setIsInitialLoad(false);
        }
    };

    const stats = useMemo(() => {
        const present = attendanceLogs.filter((l) => l.status === 'present').length;
        const late = attendanceLogs.filter((l) => l.status === 'late').length;
        const absent = attendanceLogs.filter((l) => l.status === 'absent').length;
        const total = attendanceLogs.length;
        const attended = present + late;
        const percentage = total > 0 ? Math.round((attended / total) * 100) : 0;
        return { total, present, late, absent, percentage };
    }, [attendanceLogs]);

    const filteredLogs = useMemo(() => {
        if (filter === 'all') return attendanceLogs;
        return attendanceLogs.filter((l) => l.status === filter);
    }, [attendanceLogs, filter]);

    const groupedByDate = useMemo(() => {
        const groups: { label: string; key: string; items: AttendanceWithClass[] }[] = [];
        const map = new Map<string, AttendanceWithClass[]>();

        filteredLogs.forEach((log) => {
            const d = new Date(log.timestamp);
            const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(log);
        });

        map.forEach((items, key) => {
            const d = new Date(items[0].timestamp);
            const today = new Date();
            const isToday =
                d.getFullYear() === today.getFullYear() &&
                d.getMonth() === today.getMonth() &&
                d.getDate() === today.getDate();
            const yesterday = new Date();
            yesterday.setDate(today.getDate() - 1);
            const isYesterday =
                d.getFullYear() === yesterday.getFullYear() &&
                d.getMonth() === yesterday.getMonth() &&
                d.getDate() === yesterday.getDate();

            const label = isToday
                ? 'Today'
                : isYesterday
                    ? 'Yesterday'
                    : d.toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                    });

            groups.push({ label, key, items });
        });

        return groups;
    }, [filteredLogs]);

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.7],
    });

    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const stripBg = isDark ? colorPalette.grey[900] : colorPalette.grey[50];

    const formatTime = (dateString: string) =>
        new Date(dateString).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
        });

    const SkeletonRow = () => (
        <View style={styles.row}>
            <Animated.View
                style={[styles.skel, { width: 52, height: 12, opacity: shimmerOpacity, backgroundColor: hairline }]}
            />
            <View style={{ flex: 1, gap: 8 }}>
                <Animated.View
                    style={[styles.skel, { width: '65%', height: 16, opacity: shimmerOpacity, backgroundColor: hairline }]}
                />
                <Animated.View
                    style={[styles.skel, { width: '40%', height: 12, opacity: shimmerOpacity, backgroundColor: hairline }]}
                />
            </View>
        </View>
    );

    const chipWidth = filterTrackWidth > 0 ? filterTrackWidth / filters.length - 4 : 0;

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scroll, { backgroundColor: pageFill }]}
                contentContainerStyle={{
                    flexGrow: 1,
                    paddingBottom: insets.bottom + (hideBack ? 120 : layout.spacing.xl),
                }}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadAttendanceData(true)}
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
                        {hideBack ? (
                            <View style={styles.headerSide} />
                        ) : (
                            <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                                <AppSymbol
                                    name="chevron.left"
                                    size={20}
                                    tintColor="#fff"
                                    weight="semibold"
                                    fallback={<Ionicons name="chevron-back" size={20} color="#fff" />}
                                />
                            </TouchableOpacity>
                        )}
                        <View style={styles.headerCenter}>
                            <Text style={styles.headerTitle}>Attendance</Text>
                            <Text style={styles.headerSubtitle}>
                                {stats.total > 0
                                    ? `${stats.percentage}% rate · ${stats.total} records`
                                    : 'Your records'}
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
            {stats.total > 0 ? (
                <View style={[styles.summaryStrip, { backgroundColor: stripBg, borderBottomColor: hairline }]}>
                    <View style={styles.summaryItem}>
                        <Text style={[styles.summaryValue, { color: ink }]}>{stats.present}</Text>
                        <Text style={[styles.summaryLabel, { color: muted }]}>Present</Text>
                    </View>
                    <View style={[styles.summaryDivider, { backgroundColor: hairline }]} />
                    <View style={styles.summaryItem}>
                        <Text style={[styles.summaryValue, { color: ink }]}>{stats.late}</Text>
                        <Text style={[styles.summaryLabel, { color: muted }]}>Late</Text>
                    </View>
                    <View style={[styles.summaryDivider, { backgroundColor: hairline }]} />
                    <View style={styles.summaryItem}>
                        <Text style={[styles.summaryValue, { color: ink }]}>{stats.absent}</Text>
                        <Text style={[styles.summaryLabel, { color: muted }]}>Absent</Text>
                    </View>
                    <View style={[styles.summaryDivider, { backgroundColor: hairline }]} />
                    <View style={styles.summaryItem}>
                        <Text style={[styles.summaryValue, { color: isDark ? brandAccent.dark : brandAccent.light }]}>
                            {stats.percentage}%
                        </Text>
                        <Text style={[styles.summaryLabel, { color: muted }]}>Rate</Text>
                    </View>
                </View>
            ) : null}

            <View
                style={[
                    styles.filterTrack,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' },
                ]}
                onLayout={(e) => setFilterTrackWidth(e.nativeEvent.layout.width)}
            >
                {chipWidth > 0 ? (
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.filterChip,
                            {
                                width: chipWidth,
                                backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : '#111111',
                                transform: [{ translateX: Animated.add(filterX, 2) }],
                            },
                        ]}
                    />
                ) : null}
                {filters.map((f) => {
                    const selected = filter === f.id;
                    return (
                        <Pressable
                            key={f.id}
                            onPress={() => setFilter(f.id)}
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
                                {f.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

                {isInitialLoad && loading ? (
                    <View style={{ paddingTop: layout.spacing.md }}>
                        <SkeletonRow />
                        <SkeletonRow />
                        <SkeletonRow />
                        <SkeletonRow />
                    </View>
                ) : filteredLogs.length === 0 ? (
                    <View style={styles.empty}>
                        <AppSymbol
                            name="checklist"
                            size={40}
                            tintColor={muted}
                            fallback={<Ionicons name="checkbox-outline" size={40} color={muted} />}
                        />
                        <Text style={[styles.emptyTitle, { color: ink }]}>
                            {attendanceLogs.length === 0 ? 'No attendance yet' : 'Nothing in this filter'}
                        </Text>
                        <Text style={[styles.emptyBody, { color: muted }]}>
                            {attendanceLogs.length === 0
                                ? 'Records show up after you mark attendance'
                                : 'Try another status filter'}
                        </Text>
                    </View>
                ) : (
                    groupedByDate.map((group) => (
                        <View key={group.key}>
                            <Text style={[styles.dayHeader, { color: muted }]}>{group.label}</Text>
                            {group.items.map((log, idx) => {
                                const visual = attendanceStatusVisual(log.status, isDark);
                                return (
                                <View
                                    key={log.id}
                                    style={[
                                        styles.row,
                                        idx < group.items.length - 1 && {
                                            borderBottomWidth: StyleSheet.hairlineWidth,
                                            borderBottomColor: hairline,
                                        },
                                    ]}
                                >
                                    <View style={styles.timeCol}>
                                        <Text style={[styles.timeText, { color: muted }]}>
                                            {formatTime(log.timestamp)}
                                        </Text>
                                    </View>
                                    <View
                                        style={[styles.accentBar, { backgroundColor: visual.bar }]}
                                    />
                                    <View style={styles.rowMain}>
                                        <View style={styles.rowTop}>
                                            <Text style={[styles.rowTitle, { color: ink }]} numberOfLines={1}>
                                                {log.classes?.title || 'Class'}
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
                                                {attendanceStatusLabel(log.status)}
                                            </Text>
                                        </View>
                                        <Text style={[styles.rowMeta, { color: muted }]} numberOfLines={1}>
                                            {log.classes?.course_code || 'Course'}
                                        </Text>
                                    </View>
                                </View>
                                );
                            })}
                        </View>
                    ))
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
    sheet: {
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
        paddingBottom: layout.spacing.lg,
    },
    summaryStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: layout.spacing.md,
        paddingHorizontal: layout.spacing.sm,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    summaryItem: {
        flex: 1,
        alignItems: 'center',
        gap: 2,
    },
    summaryValue: {
        fontSize: 18,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.3,
    },
    summaryLabel: {
        fontSize: 11,
        fontFamily: 'Montserrat_500Medium',
    },
    summaryDivider: {
        width: StyleSheet.hairlineWidth,
        height: 28,
    },
    filterTrack: {
        flexDirection: 'row',
        marginHorizontal: layout.spacing.lg,
        marginTop: layout.spacing.md,
        marginBottom: layout.spacing.md,
        padding: 4,
        borderRadius: 999,
        height: 52,
        position: 'relative',
        alignItems: 'center',
    },
    filterChip: {
        position: 'absolute',
        top: 4,
        bottom: 4,
        left: 0,
        borderRadius: 999,
        zIndex: 0,
    },
    filterItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        zIndex: 1,
    },
    filterLabel: {
        fontSize: 14,
        letterSpacing: -0.1,
    },
    scroll: {
        flex: 1,
    },
    dayHeader: {
        fontSize: 12,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.lg,
        paddingBottom: layout.spacing.sm,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: layout.spacing.md,
        paddingHorizontal: layout.spacing.lg,
        gap: 12,
    },
    timeCol: {
        width: 64,
        paddingTop: 2,
    },
    timeText: {
        fontSize: 12,
        fontFamily: 'Montserrat_600SemiBold',
    },
    accentBar: {
        width: 3,
        borderRadius: 2,
        alignSelf: 'stretch',
        minHeight: 36,
        marginTop: 2,
    },
    rowMain: {
        flex: 1,
        gap: 3,
    },
    rowTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    rowTitle: {
        flex: 1,
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    statusText: {
        fontSize: 11,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 0.3,
        textTransform: 'uppercase',
    },
    rowMeta: {
        fontSize: 13,
        fontFamily: 'Montserrat_400Regular',
    },
    skel: {
        borderRadius: 6,
    },
    empty: {
        alignItems: 'center',
        paddingVertical: 64,
        paddingHorizontal: layout.spacing.xl,
        gap: layout.spacing.sm,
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
});

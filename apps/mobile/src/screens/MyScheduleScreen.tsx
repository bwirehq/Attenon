import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Pressable,
    RefreshControl,
    BackHandler,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppSymbol } from '../components/AppSymbol';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { getCurrentUser } from '../services/session';
import { getStudentClasses } from '../services/data';
import type { Class } from '../lib/supabase';

/**
 * Industry agenda pattern (Apple Calendar / Fantastical / Material lists):
 * - Compact “next” status row (not a fat hero card)
 * - Solid black Today / Week pill toggle
 * - Time column + title column — no nested white cards
 * - Day section headers in week view
 */

interface MyScheduleScreenProps {
    onBack?: () => void;
    hideBack?: boolean;
    onNavigateToFaceAttendance?: (classData: Class) => void;
}

interface ClassWithEnrollment extends Class {
    enrollment: {
        student_id: string;
        class_id: string;
        enrolled_at: string;
    };
}

const DAYS_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const CACHE_KEY_SCHEDULE = '@student_schedule_classes';
const TIME_COL = 72;

export const MyScheduleScreen = ({ onBack, hideBack, onNavigateToFaceAttendance }: MyScheduleScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;
    const segmentX = useRef(new Animated.Value(0)).current;
    const [segmentWidth, setSegmentWidth] = useState(0);
    const [classes, setClasses] = useState<ClassWithEnrollment[]>([]);
    const [loading, setLoading] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<'today' | 'week'>('today');
    const [error, setError] = useState<string | null>(null);
    const [currentTime, setCurrentTime] = useState<Date>(new Date());

    useEffect(() => {
        const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
            if (hideBack || !onBack) return false;
            onBack();
            return true;
        });
        return () => backHandler.remove();
    }, [onBack, hideBack]);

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
        const timer = setInterval(() => setCurrentTime(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (segmentWidth <= 0) return;
        Animated.spring(segmentX, {
            toValue: activeTab === 'today' ? 0 : segmentWidth / 2,
            useNativeDriver: true,
            damping: 20,
            stiffness: 260,
            mass: 0.75,
        }).start();
    }, [activeTab, segmentWidth, segmentX]);

    const loadCachedData = async () => {
        try {
            const cachedClasses = await AsyncStorage.getItem(CACHE_KEY_SCHEDULE);
            if (cachedClasses) {
                setClasses(JSON.parse(cachedClasses));
                setLoading(false);
                setIsInitialLoad(false);
            }
            loadSchedule();
        } catch (err) {
            console.error('Error loading cached schedule:', err);
            loadSchedule();
        }
    };

    const loadSchedule = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else if (isInitialLoad) setLoading(true);
            setError(null);

            const user = await getCurrentUser();
            if (!user) {
                setError('User not found. Please log in again.');
                setLoading(false);
                setRefreshing(false);
                setIsInitialLoad(false);
                return;
            }

            const studentClasses = await getStudentClasses(user.id);
            setClasses(studentClasses as ClassWithEnrollment[]);
            await AsyncStorage.setItem(CACHE_KEY_SCHEDULE, JSON.stringify(studentClasses));
        } catch (err) {
            console.error('Error loading schedule:', err);
            setError('Failed to load schedule. Please try again.');
        } finally {
            setLoading(false);
            setRefreshing(false);
            setIsInitialLoad(false);
        }
    };

    const todayName = useMemo(
        () => new Date().toLocaleDateString('en-US', { weekday: 'long' }),
        []
    );

    const dateLabel = useMemo(
        () =>
            new Date().toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
            }),
        []
    );

    const parseTime = (timeStr: string): { hours: number; minutes: number } => {
        if (!timeStr || typeof timeStr !== 'string') return { hours: 0, minutes: 0 };
        const parts = timeStr.trim().split(' ');
        if (parts.length !== 2) return { hours: 0, minutes: 0 };
        const [time, modifier] = parts;
        const timeParts = time.split(':');
        if (timeParts.length !== 2) return { hours: 0, minutes: 0 };
        let hours = parseInt(timeParts[0], 10);
        const minutes = parseInt(timeParts[1], 10);
        if (isNaN(hours) || isNaN(minutes) || hours < 0 || hours > 12 || minutes < 0 || minutes > 59) {
            return { hours: 0, minutes: 0 };
        }
        const mod = modifier.toUpperCase();
        if (mod === 'AM' && hours === 12) hours = 0;
        else if (mod === 'PM' && hours !== 12) hours += 12;
        return { hours, minutes };
    };

    const getDayTimeRange = (schedule: string | null, day: string): string | null => {
        if (!schedule) return null;
        try {
            const parsed = JSON.parse(schedule);
            if (parsed && typeof parsed === 'object' && parsed[day]) {
                return String(parsed[day]).trim();
            }
        } catch {
            let s = schedule;
            if (s.includes(day + 's')) s = s.replace(day + 's', '');
            else if (s.includes(day)) s = s.replace(day, '');
            const trimmed = s.trim();
            return trimmed || null;
        }
        return null;
    };

    const parseStartFromRange = (range: string | null): { hours: number; minutes: number; label: string } | null => {
        if (!range) return null;
        const start = range.split('-')[0]?.trim();
        if (!start) return null;
        const { hours, minutes } = parseTime(start);
        return { hours, minutes, label: start };
    };

    const formatCountdown = (minutes: number): string => {
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        if (h > 0) return `${h}h ${m}m`;
        return `${m}m`;
    };

    const formatStartEnd = (range: string | null): { start: string; end: string } => {
        if (!range) return { start: '—', end: '' };
        const [start, end] = range.split('-').map((p) => p.trim());
        return { start: start || '—', end: end || '' };
    };

    const todaysClasses = useMemo(() => {
        if (!classes.length) return [];
        return classes.filter((classItem) => {
            if (!classItem.schedule) return false;
            try {
                const parsed = JSON.parse(classItem.schedule);
                if (parsed && typeof parsed === 'object') {
                    return Object.keys(parsed).some((day) => day.toLowerCase() === todayName.toLowerCase());
                }
            } catch {
                // fall through
            }
            return classItem.schedule.includes(todayName);
        });
    }, [classes, todayName]);

    const nextClassInfo = useMemo<{
        classItem: ClassWithEnrollment;
        diffMinutes: number;
        startLabel: string;
    } | null>(() => {
        if (!todaysClasses.length) return null;
        const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes();
        let best: { classItem: ClassWithEnrollment; diffMinutes: number; startLabel: string } | null = null;
        let minDiff = Infinity;

        todaysClasses.forEach((classItem) => {
            const range = getDayTimeRange(classItem.schedule as string | null, todayName);
            const info = parseStartFromRange(range);
            if (!info) return;
            const diff = info.hours * 60 + info.minutes - currentMinutes;
            if (diff > 0 && diff < minDiff) {
                minDiff = diff;
                best = { classItem, diffMinutes: diff, startLabel: info.label };
            }
        });
        return best;
    }, [todaysClasses, currentTime, todayName]);

    const groupedSchedule = useMemo(() => {
        const groups: Record<string, ClassWithEnrollment[]> = {};
        classes.forEach((classItem) => {
            if (!classItem.schedule) return;
            DAYS_ORDER.forEach((day) => {
                if (classItem.schedule?.includes(day + 's') || classItem.schedule?.includes(day)) {
                    if (!groups[day]) groups[day] = [];
                    groups[day].push(classItem);
                }
            });
        });
        const sorted: Record<string, ClassWithEnrollment[]> = {};
        DAYS_ORDER.forEach((day) => {
            if (groups[day]) sorted[day] = groups[day];
        });
        return sorted;
    }, [classes]);

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.7],
    });

    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const accent = isDark ? colorPalette.frozenLake[300] : colorPalette.frozenLake[600];
    const nextStripBg = isDark ? colorPalette.grey[900] : colorPalette.grey[50];

    const SkeletonRow = () => (
        <View style={styles.eventRow}>
            <View style={styles.timeCol}>
                <Animated.View style={[styles.skelBlock, { width: 48, height: 12, opacity: shimmerOpacity, backgroundColor: hairline }]} />
                <Animated.View style={[styles.skelBlock, { width: 40, height: 12, marginTop: 6, opacity: shimmerOpacity, backgroundColor: hairline }]} />
            </View>
            <View style={styles.eventMain}>
                <Animated.View style={[styles.skelBlock, { width: '70%', height: 16, opacity: shimmerOpacity, backgroundColor: hairline }]} />
                <Animated.View style={[styles.skelBlock, { width: '45%', height: 12, marginTop: 8, opacity: shimmerOpacity, backgroundColor: hairline }]} />
            </View>
        </View>
    );

    const renderEvent = (
        classItem: ClassWithEnrollment,
        day: string,
        idx: number,
        opts?: { isNext?: boolean; showDivider?: boolean }
    ) => {
        const range = getDayTimeRange(classItem.schedule as string | null, day);
        const { start, end } = formatStartEnd(range);
        const isNext = !!opts?.isNext;

        return (
            <TouchableOpacity
                key={`${classItem.id}-${day}-${idx}`}
                activeOpacity={0.7}
                onPress={() => onNavigateToFaceAttendance?.(classItem)}
                style={[
                    styles.eventRow,
                    opts?.showDivider !== false && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: hairline },
                ]}
            >
                <View style={styles.timeCol}>
                    <Text style={[styles.timeStart, { color: ink }]}>{start}</Text>
                    {end ? <Text style={[styles.timeEnd, { color: muted }]}>{end}</Text> : null}
                </View>

                <View style={[styles.accentBar, { backgroundColor: isNext ? ink : accent }]} />

                <View style={styles.eventMain}>
                    <View style={styles.eventTitleRow}>
                        <Text style={[styles.eventTitle, { color: ink }]} numberOfLines={2}>
                            {classItem.title}
                        </Text>
                        {isNext ? (
                            <Text style={[styles.nextLabel, { color: muted }]}>Next</Text>
                        ) : null}
                    </View>
                    <Text style={[styles.eventMeta, { color: muted }]} numberOfLines={1}>
                        {[classItem.course_code, classItem.department, classItem.level]
                            .filter(Boolean)
                            .join(' · ')}
                    </Text>
                </View>
            </TouchableOpacity>
        );
    };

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
                        onRefresh={() => loadSchedule(true)}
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
                            <Text style={styles.headerTitle}>Schedule</Text>
                            <Text style={styles.headerSubtitle}>{dateLabel}</Text>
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
                {nextClassInfo && activeTab === 'today' ? (
                    <Pressable
                        onPress={() => onNavigateToFaceAttendance?.(nextClassInfo.classItem)}
                        style={[styles.nextStrip, { backgroundColor: nextStripBg, borderBottomColor: hairline }]}
                    >
                        <View style={styles.nextStripLeft}>
                            <Text style={[styles.nextStripKicker, { color: muted }]}>Up next in</Text>
                            <Text style={[styles.nextStripCountdown, { color: ink }]}>
                                {formatCountdown(nextClassInfo.diffMinutes)}
                            </Text>
                        </View>
                        <View style={styles.nextStripRight}>
                            <Text style={[styles.nextStripTitle, { color: ink }]} numberOfLines={1}>
                                {nextClassInfo.classItem.title}
                            </Text>
                            <Text style={[styles.nextStripMeta, { color: muted }]} numberOfLines={1}>
                                {nextClassInfo.startLabel}
                                {nextClassInfo.classItem.course_code
                                    ? ` · ${nextClassInfo.classItem.course_code}`
                                    : ''}
                            </Text>
                        </View>
                        <AppSymbol
                            name="chevron.right"
                            size={14}
                            tintColor={muted}
                            weight="semibold"
                            fallback={<Ionicons name="chevron-forward" size={14} color={muted} />}
                        />
                    </Pressable>
                ) : null}

                <View
                    style={[
                        styles.segmentShell,
                        {
                            backgroundColor: isDark
                                ? 'rgba(255,255,255,0.08)'
                                : 'rgba(0,0,0,0.06)',
                        },
                    ]}
                    onLayout={(e) => setSegmentWidth(e.nativeEvent.layout.width)}
                >
                    {segmentWidth > 0 ? (
                        <Animated.View
                            pointerEvents="none"
                            style={[
                                styles.segmentChip,
                                {
                                    width: segmentWidth / 2 - 4,
                                    backgroundColor: isDark
                                        ? 'rgba(255,255,255,0.16)'
                                        : '#111111',
                                    transform: [{ translateX: Animated.add(segmentX, 2) }],
                                },
                            ]}
                        />
                    ) : null}
                    {(['today', 'week'] as const).map((tab) => {
                        const selected = activeTab === tab;
                        return (
                            <Pressable
                                key={tab}
                                onPress={() => setActiveTab(tab)}
                                style={styles.segmentItem}
                                accessibilityRole="tab"
                                accessibilityState={{ selected }}
                            >
                                <Text
                                    style={[
                                        styles.segmentLabel,
                                        {
                                            color: selected ? '#fff' : muted,
                                            fontFamily: selected
                                                ? 'Montserrat_700Bold'
                                                : 'Montserrat_500Medium',
                                        },
                                    ]}
                                >
                                    {tab === 'today' ? 'Today' : 'Week'}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                <View style={styles.list}>
                    {isInitialLoad && loading ? (
                        <>
                            <SkeletonRow />
                            <SkeletonRow />
                            <SkeletonRow />
                        </>
                    ) : error ? (
                        <View style={styles.empty}>
                            <AppSymbol
                                name="exclamationmark.triangle"
                                size={36}
                                tintColor={colors.error}
                                fallback={<Ionicons name="alert-circle-outline" size={36} color={colors.error} />}
                            />
                            <Text style={[styles.emptyTitle, { color: ink }]}>{error}</Text>
                            <TouchableOpacity
                                style={[styles.retry, { backgroundColor: ink }]}
                                onPress={() => loadSchedule()}
                            >
                                <Text style={[styles.retryText, { color: sheetBg }]}>Retry</Text>
                            </TouchableOpacity>
                        </View>
                    ) : classes.length === 0 ? (
                        <View style={styles.empty}>
                            <AppSymbol
                                name="calendar"
                                size={36}
                                tintColor={muted}
                                fallback={<Ionicons name="calendar-outline" size={36} color={muted} />}
                            />
                            <Text style={[styles.emptyTitle, { color: ink }]}>No classes enrolled</Text>
                            <Text style={[styles.emptyBody, { color: muted }]}>
                                Enroll in classes to see your schedule
                            </Text>
                        </View>
                    ) : activeTab === 'today' ? (
                        todaysClasses.length === 0 ? (
                            <View style={styles.empty}>
                                <AppSymbol
                                    name="cup.and.saucer"
                                    size={36}
                                    tintColor={muted}
                                    fallback={<Ionicons name="cafe-outline" size={36} color={muted} />}
                                />
                                <Text style={[styles.emptyTitle, { color: ink }]}>No classes today</Text>
                                <Text style={[styles.emptyBody, { color: muted }]}>Enjoy your free time</Text>
                            </View>
                        ) : (
                            <>
                                <Text style={[styles.sectionHeader, { color: muted }]}>
                                    Today · {todaysClasses.length}{' '}
                                    {todaysClasses.length === 1 ? 'class' : 'classes'}
                                </Text>
                                {todaysClasses.map((classItem, idx) =>
                                    renderEvent(classItem, todayName, idx, {
                                        isNext: nextClassInfo?.classItem.id === classItem.id,
                                        showDivider: idx < todaysClasses.length - 1,
                                    })
                                )}
                            </>
                        )
                    ) : (
                        Object.entries(groupedSchedule).map(([day, dayCourses]) => (
                            <View key={day}>
                                <View style={styles.dayHeader}>
                                    <Text style={[styles.sectionHeader, { color: day === todayName ? ink : muted }]}>
                                        {day === todayName ? `Today · ${day}` : day}
                                    </Text>
                                    <Text style={[styles.dayCount, { color: muted }]}>
                                        {dayCourses.length}
                                    </Text>
                                </View>
                                {dayCourses.map((classItem, idx) =>
                                    renderEvent(classItem, day, idx, {
                                        isNext:
                                            day === todayName &&
                                            nextClassInfo?.classItem.id === classItem.id,
                                        showDivider: idx < dayCourses.length - 1,
                                    })
                                )}
                            </View>
                        ))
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
        paddingTop: layout.spacing.md,
        paddingBottom: layout.spacing.lg,
    },
    nextStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: layout.spacing.lg,
        paddingVertical: layout.spacing.md,
        gap: layout.spacing.md,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    nextStripLeft: {
        minWidth: 72,
    },
    nextStripKicker: {
        fontSize: 11,
        fontFamily: 'Montserrat_500Medium',
    },
    nextStripCountdown: {
        marginTop: 2,
        fontSize: 20,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.5,
    },
    nextStripRight: {
        flex: 1,
        gap: 2,
    },
    nextStripTitle: {
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    nextStripMeta: {
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
    },
    segmentShell: {
        marginHorizontal: layout.spacing.lg,
        marginTop: layout.spacing.md,
        marginBottom: layout.spacing.sm,
        flexDirection: 'row',
        borderRadius: 999,
        padding: 2,
        height: 44,
        position: 'relative',
    },
    segmentChip: {
        position: 'absolute',
        top: 2,
        bottom: 2,
        left: 0,
        borderRadius: 999,
        zIndex: 0,
    },
    segmentItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1,
    },
    segmentLabel: {
        fontSize: 13,
        letterSpacing: -0.1,
    },
    list: {
        paddingTop: layout.spacing.sm,
    },
    sectionHeader: {
        fontSize: 13,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: 0.2,
        textTransform: 'uppercase',
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.md,
        paddingBottom: layout.spacing.sm,
    },
    dayHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingRight: layout.spacing.lg,
    },
    dayCount: {
        fontSize: 13,
        fontFamily: 'Montserrat_500Medium',
        paddingTop: layout.spacing.md,
    },
    eventRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: layout.spacing.md,
        paddingRight: layout.spacing.lg,
        paddingLeft: layout.spacing.lg,
        gap: 12,
    },
    timeCol: {
        width: TIME_COL,
        paddingTop: 2,
    },
    timeStart: {
        fontSize: 13,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    timeEnd: {
        marginTop: 2,
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
    },
    accentBar: {
        width: 3,
        borderRadius: 2,
        alignSelf: 'stretch',
        minHeight: 36,
        marginTop: 2,
    },
    eventMain: {
        flex: 1,
        gap: 4,
        paddingTop: 1,
    },
    eventTitleRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    eventTitle: {
        flex: 1,
        fontSize: 16,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
        lineHeight: 22,
    },
    nextLabel: {
        fontSize: 11,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        marginTop: 3,
    },
    eventMeta: {
        fontSize: 13,
        fontFamily: 'Montserrat_400Regular',
    },
    skelBlock: {
        borderRadius: 6,
    },
    empty: {
        alignItems: 'center',
        paddingVertical: 56,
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
    retry: {
        marginTop: layout.spacing.sm,
        paddingHorizontal: layout.spacing.xl,
        paddingVertical: 12,
        borderRadius: 999,
        minWidth: 120,
        alignItems: 'center',
    },
    retryText: {
        fontFamily: 'Montserrat_600SemiBold',
        fontSize: 14,
    },
});

import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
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
import { getCurrentUser } from '../services/session';
import { getStudentClasses } from '../services/data';
import { supabase } from '../lib/supabase';
import type { Class } from '../lib/supabase';
import { StudentCourseAttendanceScreen } from './StudentCourseAttendanceScreen';

const CACHE_KEY_COURSES = '@student_courses_data';
const CACHE_KEY_COURSE_STATS = '@student_course_stats';

interface CourseStats {
    [courseId: string]: {
        percentage: number;
        total: number;
    };
}

interface StudentCoursesScreenProps {
    onBack?: () => void;
    hideBack?: boolean;
}

export const StudentCoursesScreen = ({ onBack, hideBack }: StudentCoursesScreenProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const shimmerAnimation = useRef(new Animated.Value(0)).current;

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

    const [courses, setCourses] = useState<Class[]>([]);
    const [loading, setLoading] = useState(true);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedCourse, setSelectedCourse] = useState<Class | null>(null);
    const [courseStats, setCourseStats] = useState<CourseStats>({});

    const loadCachedData = async () => {
        try {
            const [cachedCourses, cachedStats] = await Promise.all([
                AsyncStorage.getItem(CACHE_KEY_COURSES),
                AsyncStorage.getItem(CACHE_KEY_COURSE_STATS),
            ]);
            if (cachedCourses) {
                setCourses(JSON.parse(cachedCourses));
                setLoading(false);
                setIsInitialLoad(false);
            }
            if (cachedStats) {
                setCourseStats(JSON.parse(cachedStats));
            }
            fetchCourses();
        } catch (error) {
            console.error('Error loading cached courses:', error);
            fetchCourses();
        }
    };

    const fetchCourseStats = async (userId: string, courseIds: string[]) => {
        try {
            const { data, error } = await supabase
                .from('attendance_logs')
                .select('class_id, status')
                .eq('student_id', userId)
                .in('class_id', courseIds);

            if (error) {
                console.error('Error fetching course stats:', error);
                return {};
            }

            const stats: CourseStats = {};
            courseIds.forEach((id) => {
                const courseLogs = data?.filter((l) => l.class_id === id) || [];
                const total = courseLogs.length;
                const present = courseLogs.filter(
                    (l) => l.status === 'present' || l.status === 'late'
                ).length;
                stats[id] = {
                    percentage: total > 0 ? Math.round((present / total) * 100) : -1,
                    total,
                };
            });
            return stats;
        } catch (error) {
            console.error('Error in fetchCourseStats:', error);
            return {};
        }
    };

    const fetchCourses = async () => {
        try {
            const user = await getCurrentUser();
            if (user) {
                const data = await getStudentClasses(user.id);
                setCourses(data);
                await AsyncStorage.setItem(CACHE_KEY_COURSES, JSON.stringify(data));

                if (data.length > 0) {
                    const stats = await fetchCourseStats(
                        user.id,
                        data.map((c) => c.id)
                    );
                    setCourseStats(stats);
                    await AsyncStorage.setItem(CACHE_KEY_COURSE_STATS, JSON.stringify(stats));
                }
            }
        } catch (error) {
            console.error('Error fetching student courses:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
            setIsInitialLoad(false);
        }
    };

    useEffect(() => {
        loadCachedData();
    }, []);

    const onRefresh = () => {
        setRefreshing(true);
        fetchCourses();
    };

    const groupedCourses = React.useMemo(() => {
        const groups: Record<string, Class[]> = {};
        courses.forEach((course) => {
            const dept = course.department || 'Other';
            if (!groups[dept]) groups[dept] = [];
            groups[dept].push(course);
        });
        return groups;
    }, [courses]);

    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';

    const percentageBar = (percentage: number) => {
        if (percentage < 0) return isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)';
        if (percentage >= 75) return isDark ? '#4ADE80' : '#1F9D5C';
        if (percentage >= 50) return isDark ? '#FBBF24' : '#C97C06';
        return isDark ? '#F87171' : '#DC3E42';
    };

    const shimmerOpacity = shimmerAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.7],
    });

    if (selectedCourse) {
        return (
            <StudentCourseAttendanceScreen
                course={selectedCourse}
                onBack={() => setSelectedCourse(null)}
            />
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={[styles.scroll, { backgroundColor: pageFill }]}
                contentContainerStyle={{
                    paddingBottom: insets.bottom + (hideBack ? 120 : layout.spacing.xl),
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
                        {hideBack ? (
                            <View style={styles.headerSide} />
                        ) : (
                            <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                                <Ionicons name="chevron-back" size={22} color="#fff" />
                            </TouchableOpacity>
                        )}
                        <View style={styles.headerCenter}>
                            <Text style={styles.headerTitle}>My Courses</Text>
                            <Text style={styles.headerSubtitle}>
                                {courses.length > 0
                                    ? `${courses.length} enrolled`
                                    : 'Enrolled classes'}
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
                {isInitialLoad && loading ? (
                    <View style={styles.section}>
                        <Animated.View
                            style={[
                                styles.skeletonLabel,
                                { backgroundColor: hairline, opacity: shimmerOpacity },
                            ]}
                        />
                        {[1, 2, 3].map((i) => (
                            <Animated.View
                                key={i}
                                style={[
                                    styles.skeletonRow,
                                    {
                                        borderBottomColor: hairline,
                                        opacity: shimmerOpacity,
                                    },
                                ]}
                            >
                                <View style={[styles.skeletonBlock, { backgroundColor: hairline, width: 72 }]} />
                                <View style={[styles.skeletonBlock, { backgroundColor: hairline, width: 180, marginTop: 8 }]} />
                            </Animated.View>
                        ))}
                    </View>
                ) : courses.length === 0 ? (
                    <View style={styles.empty}>
                        <View
                            style={[
                                styles.emptyIcon,
                                {
                                    backgroundColor: isDark
                                        ? colorPalette.grey[800]
                                        : colorPalette.grey[100],
                                },
                            ]}
                        >
                            <Ionicons name="library-outline" size={28} color={muted} />
                        </View>
                        <Text style={[styles.emptyTitle, { color: ink }]}>No courses yet</Text>
                        <Text style={[styles.emptyBody, { color: muted }]}>
                            You are not enrolled in any courses
                        </Text>
                    </View>
                ) : (
                    Object.entries(groupedCourses).map(([dept, deptCourses]) => (
                        <View key={dept}>
                            <Text style={[styles.dayHeader, { color: muted }]}>{dept}</Text>
                            {deptCourses.map((course, idx) => {
                                const stats = courseStats[course.id];
                                const percentage = stats?.percentage ?? -1;

                                return (
                                    <TouchableOpacity
                                        key={course.id}
                                        activeOpacity={0.7}
                                        onPress={() => setSelectedCourse(course)}
                                        style={[
                                            styles.row,
                                            idx < deptCourses.length - 1 && {
                                                borderBottomWidth: StyleSheet.hairlineWidth,
                                                borderBottomColor: hairline,
                                            },
                                        ]}
                                    >
                                        <View
                                            style={[
                                                styles.accentBar,
                                                { backgroundColor: percentageBar(percentage) },
                                            ]}
                                        />
                                        <View style={styles.rowMain}>
                                            <View style={styles.rowTop}>
                                                <Text
                                                    style={[styles.courseTitle, { color: ink }]}
                                                    numberOfLines={1}
                                                >
                                                    {course.title}
                                                </Text>
                                                <Text
                                                    style={[
                                                        styles.percentText,
                                                        {
                                                            color:
                                                                percentage >= 0
                                                                    ? percentageBar(percentage)
                                                                    : muted,
                                                        },
                                                    ]}
                                                >
                                                    {percentage >= 0 ? `${percentage}%` : '—'}
                                                </Text>
                                            </View>
                                            <Text style={[styles.courseMeta, { color: muted }]} numberOfLines={1}>
                                                {course.course_code}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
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
    scroll: {
        flex: 1,
    },
    sheet: {
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
        paddingBottom: layout.spacing.lg,
        paddingTop: layout.spacing.sm,
    },
    section: {
        paddingTop: layout.spacing.md,
    },
    dayHeader: {
        paddingHorizontal: layout.spacing.lg,
        paddingTop: layout.spacing.lg,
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
    accentBar: {
        width: 3,
        borderRadius: 2,
        alignSelf: 'stretch',
        minHeight: 36,
        marginTop: 2,
    },
    rowMain: {
        flex: 1,
        gap: 4,
    },
    rowTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    courseTitle: {
        flex: 1,
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: -0.2,
    },
    percentText: {
        fontSize: 13,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.2,
        minWidth: 40,
        textAlign: 'right',
    },
    courseMeta: {
        fontSize: 12,
        fontFamily: 'Montserrat_500Medium',
    },
    empty: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 80,
        paddingHorizontal: layout.spacing.xl,
        gap: 10,
    },
    emptyIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    emptyTitle: {
        fontSize: 17,
        fontFamily: 'Montserrat_600SemiBold',
        textAlign: 'center',
    },
    emptyBody: {
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
        textAlign: 'center',
    },
    skeletonLabel: {
        width: 140,
        height: 12,
        borderRadius: 6,
        marginBottom: layout.spacing.sm,
        marginHorizontal: layout.spacing.lg,
    },
    skeletonRow: {
        paddingVertical: 16,
        marginHorizontal: layout.spacing.lg,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    skeletonBlock: {
        height: 12,
        borderRadius: 6,
    },
});

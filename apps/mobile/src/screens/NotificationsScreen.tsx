import React, { useMemo, useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Modal,
    Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppSymbol } from '../components/AppSymbol';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { brandAccent } from '../theme/status';
import { useNotifications, AppNotification } from '../hooks/useNotifications';
import { getCurrentUser } from '../services/session';

interface NotificationProps {
    onBack?: () => void;
}

type NotifSection = {
    title: string;
    data: AppNotification[];
};

const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
};

const typeLabel = (type: AppNotification['type']) => {
    switch (type) {
        case 'attendance_session_started':
            return 'Attendance session';
        case 'student_attended':
            return 'Attendance';
        case 'system':
            return 'System';
        default:
            return 'Notification';
    }
};

export const NotificationsScreen = ({ onBack }: NotificationProps) => {
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const [userId, setUserId] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [selected, setSelected] = useState<AppNotification | null>(null);

    useEffect(() => {
        getCurrentUser().then((profile) => {
            if (profile) setUserId(profile.id);
        });
    }, []);

    const { notifications, loading, unreadCount, markAsRead, markAllAsRead, refresh } =
        useNotifications(userId);

    const getNotificationIcon = (type: AppNotification['type']) => {
        switch (type) {
            case 'attendance_session_started':
                return 'radio' as const;
            case 'student_attended':
                return 'checkmark-circle' as const;
            case 'system':
                return 'notifications' as const;
            default:
                return 'notifications' as const;
        }
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays}d ago`;

        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    const formatFullTime = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
        });
    };

    const openNotification = (item: AppNotification) => {
        setSelected(item);
        if (!item.is_read) {
            markAsRead(item.id);
        }
    };

    const closeNotification = () => setSelected(null);

    const sections = useMemo((): NotifSection[] => {
        const today = startOfDay(new Date());
        const yesterday = today - 24 * 60 * 60 * 1000;
        const groups: Record<'Today' | 'Yesterday' | 'Earlier', AppNotification[]> = {
            Today: [],
            Yesterday: [],
            Earlier: [],
        };

        for (const n of notifications) {
            const day = startOfDay(new Date(n.created_at));
            if (day >= today) groups.Today.push(n);
            else if (day >= yesterday) groups.Yesterday.push(n);
            else groups.Earlier.push(n);
        }

        return (['Today', 'Yesterday', 'Earlier'] as const)
            .filter((key) => groups[key].length > 0)
            .map((title) => ({ title, data: groups[title] }));
    }, [notifications]);

    const onRefresh = async () => {
        setRefreshing(true);
        await refresh();
        setRefreshing(false);
    };

    const sheetBg = isDark ? colorPalette.grey[900] : colors.white;
    const pageFill = sheetBg;
    const ink = isDark ? '#FFFFFF' : '#111111';
    const muted = isDark ? colorPalette.grey[400] : colorPalette.grey[500];
    const hairline = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    const accent = isDark ? brandAccent.dark : brandAccent.light;
    const presentColor = isDark ? '#4ADE80' : '#1F9D5C';

    const typeVisual = (type: AppNotification['type'], unread: boolean) => {
        switch (type) {
            case 'attendance_session_started':
                return {
                    color: accent,
                    bg: isDark ? 'rgba(56, 189, 248, 0.18)' : colorPalette.frozenLake[100],
                };
            case 'student_attended':
                return {
                    color: presentColor,
                    bg: isDark ? 'rgba(74, 222, 128, 0.15)' : 'rgba(31, 157, 92, 0.1)',
                };
            default:
                return {
                    color: unread ? accent : muted,
                    bg: isDark ? 'rgba(255,255,255,0.08)' : colorPalette.grey[100],
                };
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: pageFill }]}>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}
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
                    <View style={styles.headerTop}>
                        <TouchableOpacity onPress={onBack} style={styles.headerSide} hitSlop={12}>
                            <AppSymbol
                                name="chevron.left"
                                size={20}
                                tintColor="#fff"
                                weight="semibold"
                                fallback={
                                    <Ionicons name="chevron-back" size={22} color="#fff" />
                                }
                            />
                        </TouchableOpacity>
                        <View style={styles.headerCenter}>
                            <Text style={styles.headerTitle}>Notifications</Text>
                            <Text style={styles.headerSubtitle}>
                                {unreadCount > 0
                                    ? `${unreadCount} unread`
                                    : 'All caught up'}
                            </Text>
                        </View>
                        <View style={styles.headerSide}>
                            {unreadCount > 0 ? (
                                <TouchableOpacity onPress={markAllAsRead} hitSlop={8}>
                                    <Text style={styles.markAll}>Mark all</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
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
                    {loading && notifications.length === 0 ? (
                        <View style={styles.center}>
                            <ActivityIndicator size="large" color={ink} />
                        </View>
                    ) : notifications.length === 0 ? (
                        <View style={styles.center}>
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
                                <Ionicons name="notifications-outline" size={28} color={muted} />
                            </View>
                            <Text style={[styles.emptyTitle, { color: ink }]}>
                                No notifications yet
                            </Text>
                            <Text style={[styles.emptyBody, { color: muted }]}>
                                Session alerts and updates will show up here
                            </Text>
                        </View>
                    ) : (
                        sections.map((section) => (
                            <View key={section.title} style={styles.group}>
                                <Text style={[styles.groupTitle, { color: muted }]}>
                                    {section.title}
                                </Text>
                                {section.data.map((item, idx) => {
                                    const unread = !item.is_read;
                                    const visual = typeVisual(item.type, unread);
                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            activeOpacity={0.7}
                                            onPress={() => openNotification(item)}
                                            style={[
                                                styles.row,
                                                idx < section.data.length - 1 && {
                                                    borderBottomWidth: StyleSheet.hairlineWidth,
                                                    borderBottomColor: hairline,
                                                },
                                            ]}
                                        >
                                            <View
                                                style={[
                                                    styles.iconWell,
                                                    { backgroundColor: visual.bg },
                                                ]}
                                            >
                                                <Ionicons
                                                    name={getNotificationIcon(item.type)}
                                                    size={20}
                                                    color={visual.color}
                                                />
                                            </View>
                                            <View style={styles.rowMain}>
                                                <View style={styles.rowTop}>
                                                    <Text
                                                        style={[
                                                            styles.rowTitle,
                                                            {
                                                                color: ink,
                                                                fontFamily: unread
                                                                    ? 'Montserrat_700Bold'
                                                                    : 'Montserrat_500Medium',
                                                            },
                                                        ]}
                                                        numberOfLines={1}
                                                    >
                                                        {item.title}
                                                    </Text>
                                                    {unread ? (
                                                        <View
                                                            style={[
                                                                styles.dot,
                                                                { backgroundColor: accent },
                                                            ]}
                                                        />
                                                    ) : null}
                                                </View>
                                                <Text
                                                    style={[styles.rowBody, { color: muted }]}
                                                    numberOfLines={2}
                                                >
                                                    {item.message}
                                                </Text>
                                                <Text style={[styles.rowTime, { color: muted }]}>
                                                    {formatTime(item.created_at)}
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

            <Modal
                visible={!!selected}
                transparent
                animationType="slide"
                onRequestClose={closeNotification}
            >
                <View style={styles.modalRoot}>
                    <Pressable style={styles.modalScrim} onPress={closeNotification} />
                    <View
                        style={[
                            styles.detailSheet,
                            {
                                backgroundColor: sheetBg,
                                paddingBottom: Math.max(insets.bottom, 20),
                            },
                        ]}
                    >
                        <View style={[styles.sheetHandle, { backgroundColor: hairline }]} />
                        <View style={styles.detailHeader}>
                            <View style={styles.headerSide} />
                            <Text style={[styles.detailEyebrow, { color: muted }]}>
                                {selected ? typeLabel(selected.type) : ''}
                            </Text>
                            <TouchableOpacity
                                onPress={closeNotification}
                                hitSlop={12}
                                style={styles.headerSide}
                            >
                                <Ionicons name="close" size={22} color={ink} />
                            </TouchableOpacity>
                        </View>

                        {selected ? (
                            <ScrollView
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={styles.detailContent}
                            >
                                <Text style={[styles.detailTitle, { color: ink }]}>
                                    {selected.title}
                                </Text>
                                <Text style={[styles.detailTime, { color: muted }]}>
                                    {formatFullTime(selected.created_at)}
                                </Text>
                                <Text style={[styles.detailMessage, { color: muted }]}>
                                    {selected.message}
                                </Text>
                            </ScrollView>
                        ) : null}

                        <TouchableOpacity
                            style={[styles.doneBtn, { backgroundColor: colors.black }]}
                            onPress={closeNotification}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.doneBtnText}>Done</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    scroll: {
        flex: 1,
    },
    headerSection: {
        paddingHorizontal: layout.spacing.xl,
        paddingBottom: layout.spacing.xxl + 12,
    },
    headerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
    },
    headerSide: {
        width: 64,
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
    markAll: {
        fontSize: 13,
        fontFamily: 'Montserrat_600SemiBold',
        color: 'rgba(255,255,255,0.85)',
    },
    sheet: {
        marginTop: -35,
        borderTopLeftRadius: 50,
        borderTopRightRadius: 50,
        overflow: 'hidden',
        paddingTop: layout.spacing.lg,
        paddingBottom: layout.spacing.xl,
    },
    group: {
        paddingHorizontal: layout.spacing.xl,
        marginBottom: layout.spacing.md,
    },
    groupTitle: {
        fontSize: 12,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        marginBottom: layout.spacing.sm,
        marginTop: layout.spacing.sm,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        paddingVertical: 14,
        gap: 12,
    },
    iconWell: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowMain: {
        flex: 1,
        gap: 4,
    },
    rowTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    rowTitle: {
        flex: 1,
        fontSize: 15,
        letterSpacing: -0.2,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    rowBody: {
        fontSize: 13,
        fontFamily: 'Montserrat_400Regular',
        lineHeight: 18,
    },
    rowTime: {
        fontSize: 11,
        fontFamily: 'Montserrat_500Medium',
        marginTop: 2,
    },
    center: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 72,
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
    modalRoot: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    modalScrim: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.45)',
    },
    detailSheet: {
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        maxHeight: '78%',
        paddingTop: 10,
        paddingHorizontal: layout.spacing.lg,
    },
    sheetHandle: {
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: 2,
        marginBottom: 8,
    },
    detailHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: 36,
        marginBottom: 8,
    },
    detailEyebrow: {
        flex: 1,
        fontSize: 12,
        fontFamily: 'Montserrat_600SemiBold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        textAlign: 'center',
    },
    detailContent: {
        paddingBottom: layout.spacing.lg,
        alignItems: 'center',
        gap: 10,
    },
    detailTitle: {
        fontSize: 20,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: -0.3,
        lineHeight: 26,
        textAlign: 'center',
    },
    detailTime: {
        fontSize: 13,
        fontFamily: 'Montserrat_500Medium',
        textAlign: 'center',
        marginBottom: 4,
    },
    detailMessage: {
        fontSize: 15,
        fontFamily: 'Montserrat_400Regular',
        lineHeight: 22,
        textAlign: 'center',
    },
    doneBtn: {
        marginTop: 4,
        marginBottom: 4,
        borderRadius: 999,
        paddingVertical: 14,
        alignItems: 'center',
    },
    doneBtnText: {
        color: '#fff',
        fontSize: 15,
        fontFamily: 'Montserrat_600SemiBold',
    },
});

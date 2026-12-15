import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GlassMenuBar, type GlassMenuItem } from '../components/GlassMenuBar';
import { InstructorDashboard } from '../screens/InstructorDashboard';
import { InstructorScheduleScreen } from '../screens/InstructorScheduleScreen';
import { InstructorAttendanceHistoryScreen } from '../screens/InstructorAttendanceHistoryScreen';
import { InstructorSettingsScreen } from '../screens/InstructorSettingsScreen';
import { AttendanceSummaryScreen } from '../screens/AttendanceSummaryScreen';
import { navigate } from './navigationRef';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';

export type InstructorTabId = 'home' | 'schedule' | 'history' | 'settings';

type InstructorTabNavigatorProps = {
  onLogout: () => void;
};

/**
 * Persistent instructor shell — Home / Schedule / History / Settings.
 * Take Attendance and other flows cover the shell (dock hidden).
 */
export function InstructorTabNavigator({ onLogout }: InstructorTabNavigatorProps) {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<InstructorTabId>('home');
  const [shellCovered, setShellCovered] = useState(false);
  const [summarySessionId, setSummarySessionId] = useState<string | null>(null);

  const shellBg = isDark ? colorPalette.grey[950] : '#FFFFFF';

  const goTab = useCallback((id: InstructorTabId) => {
    setActiveTab(id);
  }, []);

  const items: GlassMenuItem[] = useMemo(
    () => [
      {
        id: 'home',
        label: 'Home',
        symbol: 'house.fill',
        icon: 'home',
        onPress: () => goTab('home'),
      },
      {
        id: 'schedule',
        label: 'Schedule',
        symbol: 'calendar',
        icon: 'calendar-outline',
        onPress: () => goTab('schedule'),
      },
      {
        id: 'history',
        label: 'History',
        symbol: 'clock.arrow.circlepath',
        icon: 'time-outline',
        onPress: () => goTab('history'),
      },
      {
        id: 'settings',
        label: 'Settings',
        symbol: 'gearshape.fill',
        icon: 'settings-outline',
        onPress: () => goTab('settings'),
      },
    ],
    [goTab],
  );

  if (summarySessionId) {
    return (
      <AttendanceSummaryScreen
        sessionId={summarySessionId}
        onContinue={() => setSummarySessionId(null)}
        onTakeAnother={() => {
          setSummarySessionId(null);
          goTab('home');
        }}
      />
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: shellBg }]}>
      <View
        style={[styles.pane, activeTab === 'home' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'home' ? 'auto' : 'none'}
      >
        <InstructorDashboard
          isActive={activeTab === 'home'}
          onNavigateToNotifications={() => navigate('Notifications')}
          onNavigateToSchedule={() => goTab('schedule')}
          onNavigateToHistory={() => goTab('history')}
          onNavigateToSettings={() => goTab('settings')}
          onCoverShell={setShellCovered}
        />
      </View>

      <View
        style={[styles.pane, activeTab === 'schedule' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'schedule' ? 'auto' : 'none'}
      >
        <InstructorScheduleScreen hideBack />
      </View>

      <View
        style={[styles.pane, activeTab === 'history' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'history' ? 'auto' : 'none'}
      >
        <InstructorAttendanceHistoryScreen
          hideBack
          onViewSummary={(sessionId) => setSummarySessionId(sessionId)}
        />
      </View>

      <View
        style={[styles.pane, activeTab === 'settings' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'settings' ? 'auto' : 'none'}
      >
        <InstructorSettingsScreen hideBack onLogout={onLogout} />
      </View>

      {!shellCovered ? <GlassMenuBar items={items} activeId={activeTab} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pane: {
    ...StyleSheet.absoluteFillObject,
  },
  activePane: {
    zIndex: 1,
    opacity: 1,
  },
  hidden: {
    opacity: 0,
    zIndex: 0,
  },
});

import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GlassMenuBar, type GlassMenuItem } from '../components/GlassMenuBar';
import { StudentDashboard } from '../screens/StudentDashboard';
import { MyScheduleScreen } from '../screens/MyScheduleScreen';
import { AttendanceHistoryScreen } from '../screens/AttendanceHistoryScreen';
import { StudentSettingsScreen } from '../screens/StudentSettingsScreen';
import { navigate } from './navigationRef';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';

export type StudentTabId = 'home' | 'schedule' | 'attendance' | 'settings';

type StudentTabNavigatorProps = {
  currentUserId?: string;
  onLogout: () => void;
};

/**
 * Persistent student shell — 4 glass pill tabs.
 * Courses / Profile live under Settings.
 */
export function StudentTabNavigator({ onLogout }: StudentTabNavigatorProps) {
  const { isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<StudentTabId>('home');

  // Page fill under the floating dock / home indicator — never leave this black.
  // GlassMenuBar is absolute + transparent in the safe-area pad; whatever sits
  // behind it shows through (Expo / RN safe-area pattern for floating bars).
  const shellBg = isDark ? colorPalette.grey[950] : '#FFFFFF';

  const goTab = useCallback((id: StudentTabId) => {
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
        id: 'attendance',
        label: 'Attendance',
        symbol: 'checklist',
        icon: 'checkbox-outline',
        onPress: () => goTab('attendance'),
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

  return (
    <View style={[styles.root, { backgroundColor: shellBg }]}>
      <View
        style={[styles.pane, activeTab === 'home' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'home' ? 'auto' : 'none'}
      >
        <StudentDashboard
          isActive={activeTab === 'home'}
          onNavigateToNotifications={() => navigate('Notifications')}
          onNavigateToSettings={() => goTab('settings')}
          onNavigateToFaceSetup={() => navigate('FaceSetup')}
          onNavigateToProfile={() => navigate('StudentProfile')}
          onNavigateToAttendanceHistory={() => goTab('attendance')}
          onNavigateToSchedule={() => goTab('schedule')}
          onNavigateToAllCourses={() => navigate('StudentCourses')}
          onNavigateToSelfAttendance={(sessionId, courseName) =>
            navigate('SelfAttendance', { sessionId, courseName })
          }
        />
      </View>

      <View
        style={[styles.pane, activeTab === 'schedule' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'schedule' ? 'auto' : 'none'}
      >
        <MyScheduleScreen
          hideBack
          onNavigateToFaceAttendance={(classData) =>
            navigate('FaceAttendance', { classData })
          }
        />
      </View>

      <View
        style={[styles.pane, activeTab === 'attendance' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'attendance' ? 'auto' : 'none'}
      >
        <AttendanceHistoryScreen hideBack />
      </View>

      <View
        style={[styles.pane, activeTab === 'settings' ? styles.activePane : styles.hidden]}
        pointerEvents={activeTab === 'settings' ? 'auto' : 'none'}
      >
        <StudentSettingsScreen
          hideBack
          isActive={activeTab === 'settings'}
          onLogout={onLogout}
          onNavigateToProfile={() => navigate('StudentProfile')}
          onNavigateToCourses={() => navigate('StudentCourses')}
          onNavigateToPINSetup={() => navigate('PINSetup')}
          onNavigateToFaceSetup={() => navigate('FaceSetup')}
        />
      </View>

      <GlassMenuBar items={items} activeId={activeTab} />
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

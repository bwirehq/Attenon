import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppState, Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import {
  Montserrat_300Light,
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
} from '@expo-google-fonts/montserrat';
import { SplashScreen } from './src/screens/SplashScreen';
import {
  initializeSession,
  onSessionChange,
  getCurrentUser,
  getPasswordResetRouteName,
} from './src/services/session';
import { shouldShowLockScreen, setAppLocked, hasPIN } from './src/services/security';
import {
  registerForPushNotifications,
  addNotificationResponseListener,
  getLastNotificationResponse,
  normalizeAttendanceNotificationData,
} from './src/services/push-notifications';
import { supabase } from './src/lib/supabase';
import { CustomAlert } from './src/components/CustomAlert';
import { RootNavigator } from './src/navigation/RootNavigator';
import {
  navigationRef,
  navigate,
  resetRoot,
  getCurrentRouteName,
  getCurrentRoute,
} from './src/navigation/navigationRef';

const SYSTEM_ROUTES = new Set([
  'Login',
  'RoleSelection',
  'InstructorLogin',
  'StudentLogin',
  'Register',
  'AppUnlock',
  'ForgotPassword',
  'StudentVerifyCode',
  'StudentResetPassword',
  'StudentVerifyEmail',
  'InstructorForgotPassword',
  'InstructorVerifyCode',
  'InstructorResetPassword',
]);

const RECOVERY_ROUTES = new Set(['StudentResetPassword', 'InstructorResetPassword']);
const AUTH_ENTRY_ROUTES = new Set([
  'Login',
  'RoleSelection',
  'InstructorLogin',
  'StudentLogin',
]);

const EMPTY_ALERT = { visible: false, title: '', message: '', session: null };

function isSystemRoute(route) {
  if (!route) return true;
  if (route.name === 'FaceSetup') return route.params?.isOnboarding === true;
  return SYSTEM_ROUTES.has(route.name);
}

export default function App() {
  const [fontsLoaded] = useFonts({
    Montserrat_300Light,
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
  });

  const [sessionLoading, setSessionLoading] = useState(true);
  const [initialRouteName, setInitialRouteName] = useState(null);
  const [userRole, setUserRole] = useState('student');
  const [currentUserId, setCurrentUserId] = useState('');
  const [navReady, setNavReady] = useState(false);
  const [inAppAlert, setInAppAlert] = useState({
    visible: false,
    title: '',
    message: '',
    session: null,
  });

  const isNavigatingRef = useRef(false);
  const lockScreenTimeoutRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);
  const navReadyRef = useRef(false);
  const authUserRef = useRef({ id: '', role: 'student' });
  const latestAuthEventRef = useRef(0);
  const pendingAttendanceRef = useRef(null);

  const updateAuthenticatedUser = useCallback((user) => {
    const nextUser = { id: user?.id || '', role: user?.role || 'student' };
    const previousUser = authUserRef.current;
    authUserRef.current = nextUser;

    if (previousUser.id !== nextUser.id || previousUser.role !== nextUser.role) {
      pendingAttendanceRef.current = null;
      setInAppAlert(EMPTY_ALERT);
    }

    setUserRole(nextUser.role);
    setCurrentUserId(nextUser.id);
  }, []);

  const resolveAuthenticatedRoute = useCallback(async (user, isPasswordRecovery = false) => {
    if (isPasswordRecovery) return getPasswordResetRouteName(user.role);

    const roleRoute = user.role === 'instructor' ? 'Instructor' : 'Student';
    if (Platform.OS === 'web') return roleRoute;

    if (await hasPIN()) {
      await setAppLocked(true);
      return 'AppUnlock';
    }

    return roleRoute;
  }, []);

  const markNavigating = useCallback(() => {
    isNavigatingRef.current = true;
    setTimeout(() => {
      isNavigatingRef.current = false;
    }, 400);
  }, []);

  const openAttendanceRequest = useCallback(async (payload, allowImplicitAttendance = false) => {
    const attendance = normalizeAttendanceNotificationData(payload, allowImplicitAttendance);
    if (!attendance || !navReadyRef.current) return;

    const expectedUser = authUserRef.current;
    if (!expectedUser.id || expectedUser.role !== 'student') return;

    const user = await getCurrentUser();
    if (
      !user ||
      user.id !== expectedUser.id ||
      user.role !== 'student' ||
      authUserRef.current.id !== user.id ||
      authUserRef.current.role !== 'student'
    ) {
      return;
    }

    const routeName = getCurrentRouteName();
    if (RECOVERY_ROUTES.has(routeName) || routeName === 'Login') return;

    const locked = routeName === 'AppUnlock' || (await shouldShowLockScreen());
    if (
      authUserRef.current.id !== user.id ||
      authUserRef.current.role !== 'student'
    ) {
      return;
    }

    if (locked) {
      pendingAttendanceRef.current = { ...attendance, userId: user.id };
      return;
    }

    pendingAttendanceRef.current = null;
    markNavigating();
    navigate('SelfAttendance', {
      sessionId: attendance.sessionId,
      courseName: attendance.courseName,
    });
  }, [markNavigating]);

  const handleUnlocked = useCallback(async (userId) => {
    const pending = pendingAttendanceRef.current;
    if (!pending) return;
    if (pending.userId !== userId) {
      pendingAttendanceRef.current = null;
      return;
    }

    pendingAttendanceRef.current = null;
    await openAttendanceRequest(pending);
  }, [openAttendanceRequest]);

  const handleNavigationReady = useCallback(() => {
    navReadyRef.current = true;
    setNavReady(true);

    const sequence = latestAuthEventRef.current;
    void initializeSession().then(async (state) => {
      if (latestAuthEventRef.current !== sequence) return;

      if (!state.isAuthenticated || !state.user) {
        updateAuthenticatedUser(null);
        if (getCurrentRouteName() !== 'Login') resetRoot('Login');
        return;
      }

      updateAuthenticatedUser(state.user);
      const routeName = await resolveAuthenticatedRoute(
        state.user,
        state.isPasswordRecovery
      );
      if (latestAuthEventRef.current !== sequence) return;
      if (getCurrentRouteName() !== routeName) {
        markNavigating();
        resetRoot(routeName);
      }
    }).catch((error) => {
      console.error('Auth reconciliation error:', error);
    });
  }, [markNavigating, resolveAuthenticatedRoute, updateAuthenticatedUser]);

  const scheduleLockScreenCheck = useCallback((delayMs = 500) => {
    if (lockScreenTimeoutRef.current) {
      clearTimeout(lockScreenTimeoutRef.current);
    }

    const checkLock = async () => {
      lockScreenTimeoutRef.current = null;
      if (appStateRef.current !== 'active') return;

      if (isNavigatingRef.current) {
        lockScreenTimeoutRef.current = setTimeout(checkLock, 200);
        return;
      }

      if (isSystemRoute(getCurrentRoute())) return;

      const isLocked = await shouldShowLockScreen();
      if (appStateRef.current !== 'active') return;
      if (isNavigatingRef.current) {
        lockScreenTimeoutRef.current = setTimeout(checkLock, 200);
        return;
      }

      if (isLocked && getCurrentRouteName() !== 'AppUnlock') {
        markNavigating();
        navigate('AppUnlock');
      }
    };

    lockScreenTimeoutRef.current = setTimeout(checkLock, delayMs);
  }, [markNavigating]);

  // Initialize session and choose first native-stack route
  useEffect(() => {
    if (!fontsLoaded) return;

    let mounted = true;
    const initialAuthSequence = latestAuthEventRef.current;

    async function checkInitialSession() {
      try {
        const state = await initializeSession();
        if (!mounted || latestAuthEventRef.current !== initialAuthSequence) return;

        if (state.isAuthenticated && state.user) {
          updateAuthenticatedUser(state.user);
          const routeName = await resolveAuthenticatedRoute(
            state.user,
            state.isPasswordRecovery
          );
          if (mounted && latestAuthEventRef.current === initialAuthSequence) {
            setInitialRouteName(routeName);
          }
        } else {
          updateAuthenticatedUser(null);
          setInitialRouteName('Login');
        }
      } catch (error) {
        console.error('Check session error:', error);
        if (mounted && latestAuthEventRef.current === initialAuthSequence) {
          updateAuthenticatedUser(null);
          setInitialRouteName('Login');
        }
      } finally {
        if (mounted) setSessionLoading(false);
      }
    }

    checkInitialSession();

    const { data: { subscription } } = onSessionChange((isAuthenticated, user, meta) => {
      if (!mounted) return;
      if (meta.sequence <= latestAuthEventRef.current) return;
      latestAuthEventRef.current = meta.sequence;

      if (!isAuthenticated || !user) {
        updateAuthenticatedUser(null);
        if (navReadyRef.current) {
          markNavigating();
          resetRoot('Login');
        } else {
          setInitialRouteName('Login');
        }
        return;
      }

      const previousUserId = authUserRef.current.id;
      updateAuthenticatedUser(user);

      const routeName = getCurrentRouteName();
      const resetRoute = getPasswordResetRouteName(user.role);

      if (meta?.isPasswordRecovery) {
        if (!navReadyRef.current) {
          setInitialRouteName(resetRoute);
        } else if (!RECOVERY_ROUTES.has(routeName)) {
          markNavigating();
          resetRoot(resetRoute);
        }
        return;
      }

      if (!navReadyRef.current) {
        const sequence = meta.sequence;
        void resolveAuthenticatedRoute(user).then((nextRoute) => {
          if (mounted && latestAuthEventRef.current === sequence) {
            setInitialRouteName(nextRoute);
          }
        });
        return;
      }

      const roleRoute = user.role === 'instructor' ? 'Instructor' : 'Student';
      const roleChanged =
        (routeName === 'Student' && roleRoute === 'Instructor') ||
        (routeName === 'Instructor' && roleRoute === 'Student');
      if (
        routeName !== 'AppUnlock' &&
        (
          AUTH_ENTRY_ROUTES.has(routeName) ||
          roleChanged ||
          (previousUserId && previousUserId !== user.id)
        )
      ) {
        const sequence = meta.sequence;
        void resolveAuthenticatedRoute(user).then((nextRoute) => {
          if (!mounted || latestAuthEventRef.current !== sequence) return;
          markNavigating();
          resetRoot(nextRoute);
        });
      }
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [fontsLoaded, markNavigating, resolveAuthenticatedRoute, updateAuthenticatedUser]);

  // Push notifications (students)
  useEffect(() => {
    if (sessionLoading || !navReady || !currentUserId || userRole !== 'student') return;

    let active = true;
    void registerForPushNotifications(currentUserId);

    getLastNotificationResponse().then((data) => {
      if (active && data) void openAttendanceRequest(data);
    });

    const cleanup = addNotificationResponseListener((data) => {
      if (active) void openAttendanceRequest(data);
    });

    return () => {
      active = false;
      cleanup();
    };
  }, [sessionLoading, navReady, currentUserId, userRole, openAttendanceRequest]);

  // In-app realtime alerts
  useEffect(() => {
    if (sessionLoading || !fontsLoaded || !navReady || !currentUserId) return;

    let channel = null;
    let active = true;
    setInAppAlert(EMPTY_ALERT);

    const setupInAppListener = async () => {
      try {
        const user = await getCurrentUser();
        if (!active || !user || user.id !== currentUserId) return;

        channel = supabase
          .channel(`global-notifications-${user.id}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'notifications',
              filter: `user_id=eq.${user.id}`,
            },
            (payload) => {
              if (!active || authUserRef.current.id !== currentUserId) return;
              const notification = payload.new;
              if (notification.type === 'attendance_session_started') {
                const attendance = normalizeAttendanceNotificationData(
                  notification.data,
                  true
                );
                if (!attendance) return;
                setInAppAlert({
                  visible: true,
                  title: notification.title,
                  message: notification.message,
                  session: attendance,
                });
              }
            }
          )
          .subscribe();
      } catch (err) {
        console.error('Error setting up in-app listener:', err);
      }
    };

    setupInAppListener();

    return () => {
      active = false;
      setInAppAlert(EMPTY_ALERT);
      if (channel) supabase.removeChannel(channel);
    };
  }, [sessionLoading, fontsLoaded, navReady, currentUserId]);

  // Lock screen on background/foreground
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const subscription = AppState.addEventListener('change', async (nextAppState) => {
      appStateRef.current = nextAppState;
      if (lockScreenTimeoutRef.current) {
        clearTimeout(lockScreenTimeoutRef.current);
        lockScreenTimeoutRef.current = null;
      }

      const pinExists = await hasPIN();
      if (!pinExists) return;

      const route = getCurrentRoute();
      const isSystem = isSystemRoute(route);

      if (nextAppState === 'background' || nextAppState === 'inactive') {
        if (!isSystem) {
          await setAppLocked(true);
        }
      } else if (nextAppState === 'active') {
        scheduleLockScreenCheck();
      }
    });

    return () => {
      subscription.remove();
      if (lockScreenTimeoutRef.current) {
        clearTimeout(lockScreenTimeoutRef.current);
      }
    };
  }, [scheduleLockScreenCheck]);

  if (!fontsLoaded || sessionLoading || !initialRouteName) {
    return (
      <SafeAreaProvider>
        <SplashScreen />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer
        ref={navigationRef}
        onReady={handleNavigationReady}
        onStateChange={() => {
          markNavigating();
        }}
      >
        <StatusBar style="auto" />
        <RootNavigator
          initialRouteName={initialRouteName}
          currentUserId={currentUserId}
          onUnlocked={handleUnlocked}
        />
      </NavigationContainer>

      <CustomAlert
        visible={inAppAlert.visible}
        title={inAppAlert.title}
        message={inAppAlert.message}
        onClose={() => setInAppAlert(EMPTY_ALERT)}
        icon="notifications-outline"
        actions={[
          {
            text: 'Dismiss',
            onPress: () => setInAppAlert(EMPTY_ALERT),
          },
          {
            text: 'Open',
            onPress: () => {
              const session = inAppAlert.session;
              setInAppAlert(EMPTY_ALERT);
              if (session) void openAttendanceRequest(session, true);
            },
          },
        ]}
      />
    </SafeAreaProvider>
  );
}

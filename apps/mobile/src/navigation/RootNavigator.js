import React, { useCallback } from 'react';
import { Platform } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../screens/LoginScreen';
import { RoleSelectionScreen } from '../screens/RoleSelectionScreen';
import { InstructorLoginScreen } from '../screens/InstructorLoginScreen';
import { StudentLoginScreen } from '../screens/StudentLoginScreen';
import { RegisterStudentScreen } from '../screens/RegisterStudentScreen';
import { StudentSettingsScreen } from '../screens/StudentSettingsScreen';
import { StudentTabNavigator } from './StudentTabNavigator';
import { InstructorTabNavigator } from './InstructorTabNavigator';
import { ForgotPasswordScreen } from '../screens/ForgotPasswordScreen';
import { StudentVerifyCodeScreen } from '../screens/StudentVerifyCodeScreen';
import { StudentResetPasswordScreen } from '../screens/StudentResetPasswordScreen';
import { StudentVerifyEmailScreen } from '../screens/StudentVerifyEmailScreen';
import { InstructorForgotPasswordScreen } from '../screens/InstructorForgotPasswordScreen';
import { InstructorVerifyCodeScreen } from '../screens/InstructorVerifyCodeScreen';
import { InstructorResetPasswordScreen } from '../screens/InstructorResetPasswordScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { FaceSetupScreen } from '../screens/FaceSetupScreen';
import { StudentProfileScreen } from '../screens/StudentProfileScreen';
import { AttendanceHistoryScreen } from '../screens/AttendanceHistoryScreen';
import { MyScheduleScreen } from '../screens/MyScheduleScreen';
import { PINSetupScreen } from '../screens/PINSetupScreen';
import { AppUnlockScreen } from '../screens/AppUnlockScreen';
import { FaceAttendanceScreen } from '../screens/FaceAttendanceScreen';
import { StudentCoursesScreen } from '../screens/StudentCoursesScreen';
import { StudentSelfAttendanceScreen } from '../screens/StudentSelfAttendanceScreen';
import { LiveSessionScreen } from '../screens/LiveSessionScreen';
import { getCurrentRouteName, goBack, navigate, resetRoot } from './navigationRef';
import { supabase } from '../lib/supabase';
import {
  clearPasswordRecoveryPending,
  clearSession,
  getCurrentUser,
  getPasswordResetRouteName,
  isPasswordRecoveryPending,
} from '../services/session';

const Stack = createNativeStackNavigator();

const screenOptions = {
  headerShown: false,
  animation: Platform.OS === 'ios' ? 'slide_from_right' : 'slide_from_right',
  fullScreenGestureEnabled: true,
  animationTypeForReplace: 'push',
};

export function RootNavigator({ initialRouteName = 'Login', currentUserId = '', onUnlocked }) {
  const handleLogin = useCallback((role) => {
    resetRoot(role === 'instructor' ? 'Instructor' : 'Student');
  }, []);

  const handleLogout = useCallback(async () => {
    await clearSession();
    resetRoot('Login');
  }, []);

  const handleRecoveryBack = useCallback(async () => {
    await clearPasswordRecoveryPending();
    await supabase.auth.signOut();
    resetRoot('Login');
  }, []);

  const handleEmailVerified = useCallback(async () => {
    const user = await getCurrentUser();
    if (!user) {
      resetRoot('Login');
      return;
    }
    if (user.role === 'student') {
      navigate('FaceSetup', { isOnboarding: true });
      return;
    }
    resetRoot(user.role === 'instructor' ? 'Instructor' : 'Student');
  }, []);

  return (
    <Stack.Navigator initialRouteName={initialRouteName} screenOptions={screenOptions}>
      <Stack.Screen name="Login">
        {() => (
          <LoginScreen
            onNavigateToSignIn={() => navigate('RoleSelection')}
            onNavigateToSignUp={() => navigate('Register')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="RoleSelection">
        {() => (
          <RoleSelectionScreen
            onBack={goBack}
            onSelectInstructor={() => navigate('InstructorLogin')}
            onSelectStudent={() => navigate('StudentLogin')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="InstructorLogin">
        {() => (
          <InstructorLoginScreen
            onLogin={() => handleLogin('instructor')}
            onBack={goBack}
            onForgotPassword={() => navigate('InstructorForgotPassword')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentLogin">
        {() => (
          <StudentLoginScreen
            onLogin={() => handleLogin('student')}
            onBack={goBack}
            onForgotPassword={() => navigate('ForgotPassword')}
            onSignUp={() => navigate('Register')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="Register">
        {() => (
          <RegisterStudentScreen
            onBack={goBack}
            onRegister={(email) => navigate('StudentVerifyEmail', { email })}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="ForgotPassword">
        {() => (
          <ForgotPasswordScreen
            onBack={goBack}
            onCodeSent={(email) => navigate('StudentVerifyCode', { email })}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentVerifyCode">
        {({ route }) => (
          <StudentVerifyCodeScreen
            email={route.params?.email || ''}
            onBack={goBack}
            onCodeVerified={() => navigate('StudentResetPassword')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentResetPassword">
        {() => (
          <StudentResetPasswordScreen
            onBack={handleRecoveryBack}
            onPasswordReset={() => resetRoot('Login')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentVerifyEmail">
        {({ route }) => (
          <StudentVerifyEmailScreen
            email={route.params?.email || ''}
            onBack={goBack}
            onCodeVerified={handleEmailVerified}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="InstructorForgotPassword">
        {() => (
          <InstructorForgotPasswordScreen
            onBack={goBack}
            onCodeSent={(email) => navigate('InstructorVerifyCode', { email })}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="InstructorVerifyCode">
        {({ route }) => (
          <InstructorVerifyCodeScreen
            email={route.params?.email || ''}
            onBack={goBack}
            onCodeVerified={() => navigate('InstructorResetPassword')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="InstructorResetPassword">
        {() => (
          <InstructorResetPasswordScreen
            onBack={handleRecoveryBack}
            onPasswordReset={() => resetRoot('Login')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="Instructor">
        {() => <InstructorTabNavigator onLogout={handleLogout} />}
      </Stack.Screen>

      <Stack.Screen name="Student">
        {() => (
          <StudentTabNavigator
            currentUserId={currentUserId}
            onLogout={handleLogout}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentSettings">
        {({ navigation }) => (
          <StudentSettingsScreen
            isActive={navigation.isFocused()}
            onBack={goBack}
            onLogout={handleLogout}
            onNavigateToProfile={() => navigate('StudentProfile')}
            onNavigateToCourses={() => navigate('StudentCourses')}
            onNavigateToPINSetup={() => navigate('PINSetup')}
            onNavigateToFaceSetup={() => navigate('FaceSetup')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentProfile">
        {() => <StudentProfileScreen onBack={goBack} />}
      </Stack.Screen>

      {/* Kept for deep links / legacy navigates; main access is via Student tabs */}
      <Stack.Screen name="AttendanceHistory">
        {() => <AttendanceHistoryScreen onBack={goBack} />}
      </Stack.Screen>

      <Stack.Screen name="MySchedule">
        {() => (
          <MyScheduleScreen
            onBack={goBack}
            onNavigateToFaceAttendance={(classData) =>
              navigate('FaceAttendance', { classData })
            }
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="StudentCourses">
        {() => <StudentCoursesScreen onBack={goBack} />}
      </Stack.Screen>

      <Stack.Screen name="SelfAttendance">
        {({ route }) => (
          <StudentSelfAttendanceScreen
            sessionId={route.params?.sessionId || ''}
            courseName={route.params?.courseName}
            onBack={goBack}
            onComplete={goBack}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="FaceAttendance">
        {({ route }) => (
          <FaceAttendanceScreen
            classData={route.params?.classData ?? null}
            onBack={goBack}
            onComplete={goBack}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="Notifications">
        {() => <NotificationsScreen onBack={goBack} />}
      </Stack.Screen>

      <Stack.Screen name="FaceSetup">
        {() => (
          <FaceSetupScreen
            onComplete={() => resetRoot('Student')}
            onSkip={() => resetRoot('Student')}
          />
        )}
      </Stack.Screen>

      <Stack.Screen name="PINSetup">
        {() => (
          <PINSetupScreen
            onBack={goBack}
            onComplete={goBack}
          />
        )}
      </Stack.Screen>

      <Stack.Screen
        name="AppUnlock"
        options={{
          presentation: 'fullScreenModal',
          animation: 'fade',
          gestureEnabled: false,
        }}
      >
        {() => (
          <AppUnlockScreen
            onUnlock={async () => {
              if (getCurrentRouteName() !== 'AppUnlock') return;

              const user = await getCurrentUser();
              if (getCurrentRouteName() !== 'AppUnlock') return;

              if (user && await isPasswordRecoveryPending()) {
                resetRoot(getPasswordResetRouteName(user?.role));
                return;
              }

              if (user) {
                resetRoot(user.role === 'instructor' ? 'Instructor' : 'Student');
                await onUnlocked?.(user.id);
              } else {
                resetRoot('Login');
              }
            }}
          />
        )}
      </Stack.Screen>

      <Stack.Screen
        name="LiveSession"
        options={{
          presentation: 'fullScreenModal',
          animation: 'slide_from_bottom',
        }}
      >
        {() => (
          <LiveSessionScreen
            onBack={goBack}
            instructorId={currentUserId || ''}
          />
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

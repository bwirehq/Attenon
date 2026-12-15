import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { ScreenWrapper } from '../components/ScreenWrapper';
import { BottomActionsLayout } from '../components/BottomActionsLayout';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';

interface LoginScreenProps {
  onNavigateToSignIn?: () => void;
  onNavigateToSignUp?: () => void;
  /** @deprecated Prefer onNavigateToSignIn — kept for older call sites */
  onLogin?: (role: 'student' | 'instructor') => void;
  onNavigateToForgotPassword?: () => void;
  onNavigateToInstructorForgotPassword?: () => void;
}

export const LoginScreen = ({
  onNavigateToSignIn,
  onNavigateToSignUp,
}: LoginScreenProps) => {
  const { colors, isDark } = useTheme();

  return (
    <ScreenWrapper style={{ paddingHorizontal: 0 }}>
      <BottomActionsLayout
        style={[styles.content, { backgroundColor: colors.background }]}
        actions={
          <>
            <TouchableOpacity
              style={[
                styles.loginButton,
                styles.loginButtonPrimary,
                {
                  backgroundColor: isDark ? colorPalette.grey[100] : colors.black,
                  shadowColor: isDark ? colorPalette.grey[100] : colors.black,
                },
              ]}
              onPress={onNavigateToSignIn}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.loginButtonText,
                  { color: isDark ? colors.black : colors.white },
                ]}
              >
                SIGN IN
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.loginButton,
                styles.loginButtonSecondary,
                {
                  backgroundColor: 'transparent',
                  borderColor: isDark ? colorPalette.grey[100] : colors.black,
                },
              ]}
              onPress={onNavigateToSignUp}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.loginButtonText,
                  { color: isDark ? colorPalette.grey[100] : colors.black },
                ]}
              >
                SIGN UP
              </Text>
            </TouchableOpacity>
          </>
        }
      >
        <View style={styles.header}>
          <Image
            source={require('../../assets/attenon-logo.png')}
            style={styles.logo}
            tintColor={isDark ? colorPalette.grey[100] : colors.text.primary}
            resizeMode="contain"
          />
        </View>
        <Text style={[styles.welcomeText, { color: colors.text.primary }]}>Welcome</Text>
      </BottomActionsLayout>
    </ScreenWrapper>
  );
};

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingTop: layout.spacing.xxl * 2,
    paddingHorizontal: layout.screen.horizontal,
  },
  header: {
    alignItems: 'center',
    marginBottom: layout.spacing.lg,
  },
  logo: {
    width: 180,
    height: 180,
  },
  welcomeText: {
    fontSize: 42,
    fontFamily: 'Montserrat_700Bold',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  loginButton: {
    width: '100%',
    height: layout.screen.actionButtonHeight,
    borderRadius: layout.screen.actionButtonRadius,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  loginButtonPrimary: {},
  loginButtonSecondary: {
    borderWidth: 1.5,
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  loginButtonText: {
    fontSize: 16,
    fontFamily: 'Montserrat_700Bold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
});

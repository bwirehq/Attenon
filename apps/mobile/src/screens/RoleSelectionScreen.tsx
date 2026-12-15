import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BottomActionsLayout } from '../components/BottomActionsLayout';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';

interface RoleSelectionScreenProps {
  onBack?: () => void;
  onSelectInstructor?: () => void;
  onSelectStudent?: () => void;
}

export const RoleSelectionScreen = ({
  onBack,
  onSelectInstructor,
  onSelectStudent,
}: RoleSelectionScreenProps) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.headerSection,
          {
            backgroundColor: colors.black,
            paddingTop: insets.top + layout.spacing.md,
          },
        ]}
      >
        <TouchableOpacity onPress={onBack} style={styles.backButton} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={[styles.helloText, { color: colors.white }]}>Hello</Text>
          <Text style={[styles.signInText, { color: colors.white }]}>Sign In</Text>
        </View>
      </View>

      <View style={[styles.formSection, { backgroundColor: colors.white }]}>
        <BottomActionsLayout
          style={styles.formContent}
          contentAlign="flex-start"
          actionsStyle={{ paddingHorizontal: 0 }}
          actions={
            <>
              <TouchableOpacity
                style={[
                  styles.roleButton,
                  styles.roleButtonPrimary,
                  { backgroundColor: colors.black },
                ]}
                onPress={onSelectInstructor}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="person"
                  size={20}
                  color={colors.white}
                  style={styles.roleButtonIcon}
                />
                <Text style={[styles.roleButtonText, { color: colors.white }]}>
                  Continue as Instructor
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.roleButton,
                  styles.roleButtonSecondary,
                  {
                    backgroundColor: 'transparent',
                    borderColor: colors.black,
                  },
                ]}
                onPress={onSelectStudent}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="school"
                  size={20}
                  color={colors.black}
                  style={styles.roleButtonIcon}
                />
                <Text style={[styles.roleButtonText, { color: colors.black }]}>
                  Continue as Student
                </Text>
              </TouchableOpacity>
            </>
          }
        >
          <View style={styles.copyBlock}>
            <Text style={[styles.sectionTitle, { color: colors.black }]}>
              Choose your account type
            </Text>
            <Text style={[styles.sectionBody, { color: colorPalette.grey[600] }]}>
              Pick Instructor or Student to continue into Attenon.
            </Text>
          </View>
        </BottomActionsLayout>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerSection: {
    paddingHorizontal: layout.screen.horizontal,
    paddingBottom: layout.spacing.xxl * 2,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
    marginBottom: layout.spacing.xl,
  },
  headerTextContainer: {
    marginTop: layout.spacing.md,
  },
  helloText: {
    fontSize: 32,
    fontFamily: 'Montserrat_300Light',
    marginBottom: layout.spacing.xs / 2,
  },
  signInText: {
    fontSize: 32,
    fontFamily: 'Montserrat_700Bold',
  },
  formSection: {
    flex: 1,
    marginTop: -35,
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
    overflow: 'hidden',
  },
  formContent: {
    flex: 1,
    paddingHorizontal: layout.screen.horizontal,
    paddingTop: layout.spacing.xxl,
  },
  copyBlock: {
    width: '100%',
    alignItems: 'flex-start',
    gap: layout.spacing.sm,
    paddingTop: layout.spacing.md,
  },
  sectionTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: 'Montserrat_700Bold',
    letterSpacing: -0.3,
  },
  sectionBody: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Montserrat_400Regular',
    maxWidth: 280,
  },
  roleButton: {
    width: '100%',
    height: layout.screen.actionButtonHeight,
    borderRadius: layout.screen.actionButtonRadius,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleButtonPrimary: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  roleButtonSecondary: {
    borderWidth: 1.5,
  },
  roleButtonIcon: {
    marginRight: layout.spacing.sm,
  },
  roleButtonText: {
    fontSize: 16,
    fontFamily: 'Montserrat_600SemiBold',
  },
});

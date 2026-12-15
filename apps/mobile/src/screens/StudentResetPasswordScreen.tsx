import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { BottomActionsLayout } from '../components/BottomActionsLayout';
import { Input } from '../components/Input';
import { updatePassword } from '../services/auth';
import { clearSession } from '../services/session';

interface StudentResetPasswordScreenProps {
    onBack?: () => void;
    onPasswordReset?: () => void;
}

export const StudentResetPasswordScreen = ({ onBack, onPasswordReset }: StudentResetPasswordScreenProps) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const canSubmit = Boolean(password.trim() && confirmPassword.trim() && !loading);

    const handleBack = async () => {
        await clearSession();
        onBack?.();
    };

    const handleResetPassword = async () => {
        if (!password.trim()) {
            setError('Please enter a new password');
            return;
        }

        if (password.length < 6) {
            setError('Password must be at least 6 characters long');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const result = await updatePassword(password);
            if (!result.success) {
                setError(result.error || 'Failed to reset password');
                return;
            }
            onPasswordReset?.();
        } catch (err: any) {
            setError(err?.message || 'Failed to reset password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={[styles.headerSection, {
                backgroundColor: colors.black,
                paddingTop: insets.top + layout.spacing.md,
            }]}>
                <TouchableOpacity onPress={handleBack} style={styles.backButton} activeOpacity={0.7}>
                    <Ionicons name="arrow-back" size={24} color={colors.white} />
                </TouchableOpacity>
                <View style={styles.headerTextContainer}>
                    <Text style={[styles.helloText, { color: colors.white }]}>Reset</Text>
                    <Text style={[styles.signInText, { color: colors.white }]}>Password</Text>
                </View>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={[styles.formSection, { backgroundColor: colors.white }]}
            >
                <BottomActionsLayout
                    style={styles.formContent}
                    contentAlign="flex-start"
                    actionsStyle={{ paddingHorizontal: 0 }}
                    actions={
                        <TouchableOpacity
                            style={[styles.resetButton, {
                                backgroundColor: colors.black,
                                opacity: canSubmit ? 1 : 0.5,
                            }]}
                            onPress={handleResetPassword}
                            disabled={!canSubmit}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.resetButtonText, { color: colors.white }]}>
                                {loading ? 'Resetting...' : 'RESET PASSWORD'}
                            </Text>
                        </TouchableOpacity>
                    }
                >
                    {error ? (
                        <View style={styles.errorContainer}>
                            <Ionicons name="alert-circle" size={20} color="#c33" />
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    <Input
                        label="New Password"
                        value={password}
                        onChangeText={(text) => {
                            setPassword(text);
                            setError(null);
                        }}
                        placeholder="Enter new password"
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="password-new"
                        icon="lock-closed-outline"
                    />

                    <Input
                        label="Confirm Password"
                        value={confirmPassword}
                        onChangeText={(text) => {
                            setConfirmPassword(text);
                            setError(null);
                        }}
                        placeholder="Confirm new password"
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="password-new"
                        icon="lock-closed-outline"
                    />
                </BottomActionsLayout>
            </KeyboardAvoidingView>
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
    errorContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: layout.spacing.sm,
        padding: layout.spacing.md,
        borderRadius: layout.borderRadius.md,
        marginBottom: layout.spacing.lg,
        backgroundColor: '#fee',
        width: '100%',
    },
    errorText: {
        flex: 1,
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
        color: '#c33',
    },
    resetButton: {
        width: '100%',
        height: layout.screen.actionButtonHeight,
        borderRadius: layout.screen.actionButtonRadius,
        justifyContent: 'center',
        alignItems: 'center',
    },
    resetButtonText: {
        fontSize: 16,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 1.2,
    },
});

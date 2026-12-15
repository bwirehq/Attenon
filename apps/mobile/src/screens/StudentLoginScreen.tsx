import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { BottomActionsLayout } from '../components/BottomActionsLayout';
import { Input } from '../components/Input';
import { login } from '../services/auth';

interface StudentLoginScreenProps {
    onLogin?: () => void;
    onBack?: () => void;
    onForgotPassword?: () => void;
    onSignUp?: () => void;
}

export const StudentLoginScreen = ({ onLogin, onBack, onForgotPassword, onSignUp }: StudentLoginScreenProps) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleLogin = async () => {
        if (!email.trim() || !password.trim()) {
            setError('Please enter both email and password');
            return;
        }

        setLoading(true);
        setError(null);

        const result = await login({ email: email.trim(), password });

        setLoading(false);

        if (result.success) {
            onLogin?.();
        } else {
            setError(result.error || 'Failed to log in. Please try again.');
        }
    };

    return (
        <View style={styles.container}>
            <View style={[styles.headerSection, {
                backgroundColor: colors.black,
                paddingTop: insets.top + layout.spacing.md,
            }]}>
                <TouchableOpacity onPress={onBack} style={styles.backButton} activeOpacity={0.7}>
                    <Ionicons name="arrow-back" size={24} color={colors.white} />
                </TouchableOpacity>
                <View style={styles.headerTextContainer}>
                    <Text style={[styles.helloText, { color: colors.white }]}>Hello</Text>
                    <Text style={[styles.signInText, { color: colors.white }]}>Sign In</Text>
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
                        <>
                            <TouchableOpacity
                                style={[styles.signInButton, {
                                    backgroundColor: colors.black,
                                    opacity: (!email.trim() || !password.trim() || loading) ? 0.5 : 1,
                                }]}
                                onPress={handleLogin}
                                disabled={!email.trim() || !password.trim() || loading}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.signInButtonText, { color: colors.white }]}>
                                    {loading ? 'Loading...' : 'SIGN IN'}
                                </Text>
                            </TouchableOpacity>
                            <View style={styles.signUpContainer}>
                                <Text style={[styles.signUpText, { color: colorPalette.grey[600] }]}>
                                    Don't have an account?{' '}
                                </Text>
                                <TouchableOpacity activeOpacity={0.7} onPress={onSignUp}>
                                    <Text style={[styles.signUpLink, { color: colorPalette.grey[900] }]}>
                                        Sign Up
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    }
                >
                    {error ? (
                        <View style={styles.errorContainer}>
                            <Ionicons name="alert-circle" size={20} color="#c33" />
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    <Input
                        label="Email"
                        value={email}
                        onChangeText={(text) => {
                            setEmail(text);
                            setError(null);
                        }}
                        placeholder="Enter your email"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoComplete="email"
                        icon="mail-outline"
                    />

                    <Input
                        label="Password"
                        value={password}
                        onChangeText={(text) => {
                            setPassword(text);
                            setError(null);
                        }}
                        placeholder="Enter your password"
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="password"
                        icon="lock-closed-outline"
                    />

                    <TouchableOpacity
                        style={styles.forgotPassword}
                        onPress={onForgotPassword}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.forgotPasswordText}>Forgot password?</Text>
                    </TouchableOpacity>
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
        padding: layout.spacing.md,
        borderRadius: layout.borderRadius.md,
        marginBottom: layout.spacing.lg,
        gap: layout.spacing.sm,
        backgroundColor: '#fee',
        width: '100%',
    },
    errorText: {
        flex: 1,
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
        color: '#c33',
    },
    forgotPassword: {
        alignSelf: 'flex-end',
        marginTop: -layout.spacing.xs,
        marginBottom: layout.spacing.md,
    },
    forgotPasswordText: {
        fontSize: 14,
        fontFamily: 'Montserrat_500Medium',
        color: colorPalette.grey[600],
    },
    signInButton: {
        width: '100%',
        height: layout.screen.actionButtonHeight,
        borderRadius: layout.screen.actionButtonRadius,
        justifyContent: 'center',
        alignItems: 'center',
    },
    signInButtonText: {
        fontSize: 16,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 1.2,
    },
    signUpContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: layout.spacing.sm,
    },
    signUpText: {
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
    },
    signUpLink: {
        fontSize: 14,
        fontFamily: 'Montserrat_600SemiBold',
    },
});

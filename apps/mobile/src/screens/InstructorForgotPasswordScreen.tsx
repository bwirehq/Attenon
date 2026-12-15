import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';
import { BottomActionsLayout } from '../components/BottomActionsLayout';
import { Input } from '../components/Input';
import { resetPassword } from '../services/auth';

interface InstructorForgotPasswordScreenProps {
    onBack?: () => void;
    onCodeSent?: (email: string) => void;
}

export const InstructorForgotPasswordScreen = ({ onBack, onCodeSent }: InstructorForgotPasswordScreenProps) => {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSendCode = async () => {
        if (!email.trim()) {
            setError('Please enter your email address');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const result = await resetPassword(email.trim());
            if (result.success) {
                onCodeSent?.(email.trim());
            } else {
                setError(result.error || 'Failed to send reset code. Please try again.');
            }
        } catch (err) {
            setError('An unexpected error occurred. Please try again.');
            console.error(err);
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
                <TouchableOpacity
                    onPress={onBack}
                    style={styles.backButton}
                    activeOpacity={0.7}
                >
                    <Ionicons name="arrow-back" size={24} color={colors.white} />
                </TouchableOpacity>
                <View style={styles.headerTextContainer}>
                    <Text style={[styles.helloText, { color: colors.white }]}>Forgot</Text>
                    <Text style={[styles.signInText, { color: colors.white }]}>Password?</Text>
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
                            style={[styles.sendButton, {
                                backgroundColor: colors.black,
                                opacity: (!email.trim() || loading) ? 0.5 : 1,
                            }]}
                            onPress={handleSendCode}
                            disabled={!email.trim() || loading}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.sendButtonText, { color: colors.white }]}>
                                {loading ? 'Sending...' : 'SEND CODE'}
                            </Text>
                        </TouchableOpacity>
                    }
                >
                    {error ? (
                        <View style={[styles.errorContainer, { backgroundColor: '#fee' }]}>
                            <Ionicons name="alert-circle" size={20} color="#c33" />
                            <Text style={[styles.errorText, { color: '#c33' }]}>{error}</Text>
                        </View>
                    ) : null}

                    <View style={styles.copyBlock}>
                        <Text style={[styles.sectionTitle, { color: colors.black }]}>
                            Reset your password
                        </Text>
                        <Text style={[styles.sectionBody, { color: colorPalette.grey[600] }]}>
                            Enter your email and we’ll send a 6-digit code to continue.
                        </Text>
                    </View>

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
        width: '100%',
    },
    errorText: {
        flex: 1,
        fontSize: 14,
        fontFamily: 'Montserrat_400Regular',
    },
    copyBlock: {
        width: '100%',
        alignItems: 'flex-start',
        gap: layout.spacing.sm,
        marginBottom: layout.spacing.xl,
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
        maxWidth: 320,
    },
    sendButton: {
        width: '100%',
        height: layout.screen.actionButtonHeight,
        borderRadius: layout.screen.actionButtonRadius,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendButtonText: {
        fontSize: 16,
        fontFamily: 'Montserrat_700Bold',
        letterSpacing: 1.2,
    },
});

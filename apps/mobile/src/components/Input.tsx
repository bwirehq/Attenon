import React, { useState } from 'react';
import { View, TextInput, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/useTheme';
import { colorPalette } from '../theme/colors';
import { layout } from '../theme/layout';

interface InputProps {
    label: string;
    value: string;
    onChangeText?: (text: string) => void;
    placeholder?: string;
    secureTextEntry?: boolean;
    error?: string;
    keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
    autoComplete?: string;
    icon?: keyof typeof Ionicons.glyphMap;
    /** @deprecated underline is kept for compatibility; filled is the default look */
    variant?: 'default' | 'underline' | 'filled';
    editable?: boolean;
}

export const Input = ({
    label,
    value,
    onChangeText,
    placeholder,
    secureTextEntry,
    error,
    keyboardType = 'default',
    autoCapitalize = 'sentences',
    autoComplete,
    icon,
    variant = 'filled',
    editable = true,
}: InputProps) => {
    const { colors, isDark } = useTheme();
    const [isFocused, setIsFocused] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const isUnderline = variant === 'underline';
    const isEditable = editable !== false;
    const isPasswordField = secureTextEntry === true;
    const shouldShowPassword = isPasswordField && showPassword;

    const fillIdle = isDark ? colorPalette.grey[800] : colorPalette.grey[100];
    const fillFocused = isDark ? colorPalette.grey[700] : colorPalette.grey[200];
    const labelColor = isDark ? colorPalette.grey[300] : colorPalette.grey[600];
    const iconColor = isFocused && isEditable
        ? (isDark ? colorPalette.grey[100] : colors.text.primary)
        : colors.text.secondary;

    return (
        <View style={styles.container}>
            <Text style={[styles.label, { color: labelColor }]}>{label}</Text>
            <View
                style={[
                    styles.inputWrapper,
                    isUnderline && styles.inputWrapperUnderline,
                    !isUnderline && {
                        backgroundColor: isFocused && isEditable ? fillFocused : fillIdle,
                        borderWidth: 0,
                    },
                    !!error && !isUnderline && {
                        backgroundColor: isDark ? '#3f1d1d' : '#fee2e2',
                    },
                    isUnderline && {
                        borderBottomColor: error
                            ? '#EF4444'
                            : (isFocused && isEditable
                                ? (isDark ? colorPalette.grey[100] : colors.text.primary)
                                : colors.border),
                    },
                ]}
            >
                {icon ? (
                    <Ionicons
                        name={icon}
                        size={20}
                        color={error ? '#EF4444' : iconColor}
                        style={styles.icon}
                    />
                ) : null}
                <TextInput
                    style={[
                        styles.input,
                        icon ? styles.inputWithIcon : null,
                        isUnderline ? styles.inputUnderline : null,
                        isPasswordField ? styles.inputWithPasswordToggle : null,
                        { color: colors.text.primary },
                        !editable ? { opacity: 0.6 } : null,
                    ]}
                    value={value}
                    onChangeText={onChangeText || (() => {})}
                    placeholder={placeholder}
                    placeholderTextColor={isDark ? colorPalette.grey[500] : colorPalette.grey[400]}
                    secureTextEntry={isPasswordField && !shouldShowPassword}
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    autoComplete={autoComplete as any}
                    editable={editable}
                    onFocus={() => isEditable && setIsFocused(true)}
                    onBlur={() => isEditable && setIsFocused(false)}
                />
                {isPasswordField ? (
                    <TouchableOpacity
                        onPress={() => setShowPassword(!showPassword)}
                        style={styles.passwordToggle}
                        activeOpacity={0.7}
                    >
                        <Ionicons
                            name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                            size={20}
                            color={colors.text.secondary}
                        />
                    </TouchableOpacity>
                ) : null}
            </View>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: layout.spacing.md,
        width: '100%',
    },
    label: {
        fontSize: 13,
        fontFamily: 'Montserrat_500Medium',
        marginBottom: layout.spacing.sm,
        letterSpacing: 0.2,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: layout.screen.actionButtonRadius,
        paddingHorizontal: layout.spacing.lg,
        minHeight: layout.screen.actionButtonHeight,
    },
    inputWrapperUnderline: {
        borderWidth: 0,
        borderBottomWidth: 1,
        borderRadius: 0,
        paddingHorizontal: 0,
        minHeight: 48,
    },
    icon: {
        marginRight: layout.spacing.sm,
    },
    input: {
        flex: 1,
        height: layout.screen.actionButtonHeight,
        fontSize: 16,
        fontFamily: 'Montserrat_400Regular',
        paddingVertical: 0,
    },
    inputWithIcon: {
        paddingLeft: 0,
    },
    inputWithPasswordToggle: {
        paddingRight: 0,
    },
    inputUnderline: {
        height: 48,
        paddingHorizontal: 0,
    },
    passwordToggle: {
        padding: layout.spacing.xs,
        marginLeft: layout.spacing.xs,
    },
    errorText: {
        fontSize: 12,
        fontFamily: 'Montserrat_400Regular',
        color: '#EF4444',
        marginTop: layout.spacing.xs,
    },
});

import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout } from '../theme/layout';

interface BottomActionsLayoutProps {
    children: React.ReactNode;
    actions: React.ReactNode;
    style?: StyleProp<ViewStyle>;
    contentStyle?: StyleProp<ViewStyle>;
    actionsStyle?: StyleProp<ViewStyle>;
    /** When false, skip safe-area bottom inset (parent already handles it). Default true. */
    includeSafeArea?: boolean;
    /** Vertical alignment of the main content block. Default 'center'. */
    contentAlign?: 'center' | 'flex-start' | 'flex-end';
}

/**
 * Shared screen shell: main content above, primary actions pinned near the bottom.
 * Use on welcome, role pickers, and similar auth/onboarding surfaces.
 */
export const BottomActionsLayout = ({
    children,
    actions,
    style,
    contentStyle,
    actionsStyle,
    includeSafeArea = true,
    contentAlign = 'center',
}: BottomActionsLayoutProps) => {
    const insets = useSafeAreaInsets();
    const bottomPad = includeSafeArea
        ? Math.max(insets.bottom, layout.spacing.lg) + layout.spacing.md
        : layout.spacing.xl;

    return (
        <View style={[styles.root, style]}>
            <View style={[styles.content, { justifyContent: contentAlign }, contentStyle]}>
                {children}
            </View>
            <View style={[styles.actions, { paddingBottom: bottomPad }, actionsStyle]}>
                {actions}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    root: {
        flex: 1,
        width: '100%',
    },
    content: {
        flex: 1,
        width: '100%',
        alignItems: 'center',
    },
    actions: {
        width: '100%',
        gap: layout.spacing.md,
        paddingTop: layout.spacing.md,
    },
});

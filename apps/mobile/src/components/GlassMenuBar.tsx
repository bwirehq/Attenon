import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  StyleProp,
  ViewStyle,
  Animated,
  LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppSymbol } from './AppSymbol';
import { useTheme } from '../theme/useTheme';

const PILL_PAD = 4;
const CHIP_INSET = 2;
const DOCK_H_INSET = 22;

export type GlassMenuItem = {
  id: string;
  label: string;
  onPress: () => void;
  /** SF Symbol name — used on iOS only */
  symbol: string;
  icon: keyof typeof Ionicons.glyphMap;
};

type GlassMenuBarProps = {
  items: GlassMenuItem[];
  activeId?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Floating dock. iOS can use liquid glass when available; Android (and any
 * build without expo-blur / expo-glass-effect linked) uses a solid pill —
 * mounting BlurView/GlassView without native managers crashes Fabric.
 */
export function GlassMenuBar({ items, activeId, style }: GlassMenuBarProps) {
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );
  const chipX = useRef(new Animated.Value(0)).current;
  const chipOpacity = useRef(new Animated.Value(0)).current;

  const slotWidth =
    trackWidth > 0 ? (trackWidth - PILL_PAD * 2) / Math.max(items.length, 1) : 0;
  const chipWidth = Math.max(slotWidth - CHIP_INSET * 2, 0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    Animated.parallel([
      Animated.spring(chipX, {
        toValue: PILL_PAD + CHIP_INSET + activeIndex * slotWidth,
        useNativeDriver: true,
        damping: 20,
        stiffness: 260,
        mass: 0.75,
      }),
      Animated.timing(chipOpacity, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeIndex, slotWidth, chipX, chipOpacity]);

  const onTrackLayout = (e: LayoutChangeEvent) => {
    setTrackWidth(e.nativeEvent.layout.width);
  };

  const activeTint = isDark ? '#FFFFFF' : '#111111';
  const idleTint = isDark ? 'rgba(255,255,255,0.72)' : 'rgba(28,28,30,0.72)';

  let canUseGlass = false;
  if (Platform.OS === 'ios') {
    try {
      const glass = require('expo-glass-effect') as typeof import('expo-glass-effect');
      canUseGlass =
        glass.isLiquidGlassAvailable() && glass.isGlassEffectAPIAvailable();
    } catch {
      canUseGlass = false;
    }
  }

  const bar = (
    <View style={styles.row} onLayout={onTrackLayout}>
      {chipWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.chip,
            {
              width: chipWidth,
              opacity: chipOpacity,
              transform: [{ translateX: chipX }],
              backgroundColor: isDark
                ? 'rgba(255,255,255,0.18)'
                : 'rgba(0,0,0,0.08)',
              borderColor: isDark
                ? 'rgba(255,255,255,0.14)'
                : 'rgba(0,0,0,0.06)',
            },
          ]}
        />
      )}

      {items.map((item) => {
        const active = activeId === item.id;
        const tint = active ? activeTint : idleTint;

        return (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
          >
            <AppSymbol
              name={item.symbol}
              size={23}
              tintColor={tint}
              weight={active ? 'bold' : 'regular'}
              fallback={<Ionicons name={item.icon} size={23} color={tint} />}
            />
            <Text
              style={[
                styles.label,
                {
                  color: tint,
                  fontFamily: active
                    ? 'Montserrat_700Bold'
                    : 'Montserrat_500Medium',
                },
              ]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const barTint = isDark
    ? 'rgba(20, 22, 26, 0.72)'
    : 'rgba(255, 255, 255, 0.78)';

  let glassPill: React.ReactNode;

  if (canUseGlass) {
    const { GlassView } = require('expo-glass-effect') as typeof import('expo-glass-effect');
    glassPill = (
      <View style={[styles.pillShell, styles.pillLift]}>
        <GlassView
          style={styles.pill}
          glassEffectStyle="regular"
          isInteractive
          colorScheme={isDark ? 'dark' : 'light'}
          tintColor={barTint}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFillObject,
              {
                backgroundColor: isDark
                  ? 'rgba(12,14,18,0.35)'
                  : 'rgba(255,255,255,0.45)',
              },
            ]}
          />
          {bar}
        </GlassView>
      </View>
    );
  } else {
    // Solid pill — do NOT mount BlurView; Android builds often lack ExpoBlurView.
    glassPill = (
      <View style={[styles.pillShell, styles.pillLift]}>
        <View
          style={[
            styles.pill,
            styles.fallbackPill,
            {
              borderColor: isDark
                ? 'rgba(255,255,255,0.2)'
                : 'rgba(0,0,0,0.1)',
              backgroundColor: isDark
                ? 'rgba(28,30,34,0.96)'
                : 'rgba(255,255,255,0.96)',
            },
          ]}
        >
          {bar}
        </View>
      </View>
    );
  }

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dock,
        {
          paddingBottom: Math.max(insets.bottom, 10),
          paddingHorizontal: DOCK_H_INSET,
        },
        style,
      ]}
    >
      {glassPill}
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    zIndex: 100,
    elevation: 100,
  },
  pillShell: {
    width: '100%',
    maxWidth: 400,
  },
  pillLift: {
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 6,
      },
      default: {},
    }),
  },
  pill: {
    borderRadius: 999,
    overflow: 'hidden',
    minHeight: 64,
    justifyContent: 'center',
  },
  fallbackPill: {
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: PILL_PAD,
    paddingVertical: PILL_PAD,
    position: 'relative',
  },
  chip: {
    position: 'absolute',
    left: 0,
    top: PILL_PAD + CHIP_INSET,
    bottom: PILL_PAD + CHIP_INSET,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 0,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
    zIndex: 1,
  },
  label: {
    fontSize: 10,
    textAlign: 'center',
    letterSpacing: -0.1,
  },
});

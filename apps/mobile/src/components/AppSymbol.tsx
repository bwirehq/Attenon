import React from 'react';
import { ColorValue, Platform } from 'react-native';

type AppSymbolProps = {
  name: string;
  size?: number;
  tintColor?: ColorValue;
  weight?: string;
  fallback: React.ReactNode;
};

/**
 * SF Symbols are iOS-only. Never import/mount expo-symbols on Android —
 * this binary has no SymbolModule view manager and Fabric crashes with:
 * IllegalViewOperationException: Can't find viewType 'ViewManagerAdapter_SymbolModule'
 */
export function AppSymbol({ fallback, ...props }: AppSymbolProps) {
  if (Platform.OS !== 'ios') {
    return <>{fallback}</>;
  }

  // Lazy require so Android bundles never touch the native module.
  const { SymbolView } = require('expo-symbols') as typeof import('expo-symbols');
  return (
    <SymbolView
      name={props.name as React.ComponentProps<typeof SymbolView>['name']}
      size={props.size}
      tintColor={props.tintColor}
      weight={props.weight as React.ComponentProps<typeof SymbolView>['weight']}
      fallback={fallback}
    />
  );
}

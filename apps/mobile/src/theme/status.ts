/**
 * Status + brand colour rules (Linear / Stripe / Meridian pattern):
 *
 * 1. Chrome stays black / white / grey (headers, pills, hairlines)
 * 2. One brand accent (Frozen Lake) for interactive / brand moments
 * 3. Soft semantic colours ONLY for state — always with a text label
 *    — not neon fills, not rainbow decoration
 */
import { colorPalette } from './colors';

export type AttendanceStatus = 'present' | 'late' | 'absent' | string;

/** Brand accent — the one chromatic colour on chrome */
export const brandAccent = {
  light: colorPalette.frozenLake[600],
  dark: colorPalette.frozenLake[300],
  softLight: colorPalette.frozenLake[50],
  softDark: colorPalette.frozenLake[900],
};

/** Quiet semantic statuses — readable, not carnival */
const semantic = {
  present: { light: '#1F9D5C', dark: '#4ADE80' }, // success green (Meridian-like)
  late: { light: '#C97C06', dark: '#FBBF24' }, // warning amber
  absent: { light: '#DC3E42', dark: '#F87171' }, // critical red
};

export function attendanceStatusVisual(
  status: AttendanceStatus,
  isDark: boolean
): {
  bar: string;
  label: string;
  weight: 'bold' | 'semibold' | 'medium';
} {
  switch (status) {
    case 'present':
      return {
        bar: isDark ? semantic.present.dark : semantic.present.light,
        label: isDark ? semantic.present.dark : semantic.present.light,
        weight: 'bold',
      };
    case 'late':
      return {
        bar: isDark ? semantic.late.dark : semantic.late.light,
        label: isDark ? semantic.late.dark : semantic.late.light,
        weight: 'semibold',
      };
    case 'absent':
      return {
        bar: isDark ? semantic.absent.dark : semantic.absent.light,
        label: isDark ? semantic.absent.dark : semantic.absent.light,
        weight: 'semibold',
      };
    default:
      return {
        bar: isDark ? 'rgba(255,255,255,0.25)' : 'rgba(17,17,17,0.25)',
        label: isDark ? 'rgba(255,255,255,0.55)' : 'rgba(17,17,17,0.55)',
        weight: 'medium',
      };
  }
}

export function attendanceStatusLabel(status: AttendanceStatus): string {
  if (!status) return 'Unknown';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

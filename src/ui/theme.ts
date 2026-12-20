import { DarkTheme, type Theme } from 'expo-router';

export const colors = {
  background: '#0B0B0E',
  surface: '#17171C',
  surfaceRaised: '#222229',
  border: '#2E2E37',
  text: '#F4F4F6',
  textMuted: '#9A9AA6',
  accent: '#4ADE80',
  danger: '#F87171',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

/** Minimum touch target, in dp (plan: at least 48). */
export const touchTarget = 48;

/** Tabular digits so numbers don't shift width while typing. */
export const tabularNums = { fontVariant: ['tabular-nums' as const] };

export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
};

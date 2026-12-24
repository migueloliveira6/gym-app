import { DefaultTheme, type Theme } from 'expo-router';

/**
 * "Duas metades": the top half of every screen is sage and is for reading, the bottom half is
 * nearly black and is for touching. Contrast ratios are in the design doc.
 */
export const colors = {
  // Top half
  sage: '#9EC5AB',
  sageMuted: '#1D4A3C', // secondary text on sage
  sageHint: '#3F6B57', // placeholders on sage, only in big letters
  sageTrack: '#7DAC90',
  sageDot: '#74A387',
  sageLine: '#6E9F82',
  dangerOnSage: '#7A1F12',
  // Bottom half (ink is also the text on sage)
  ink: '#011502',
  text: '#EAF3EC',
  textMuted: '#8FAE9B',
  card: '#01200F',
  active: '#104F55',
  activeMuted: '#B7D3C0', // secondary text on active
  line: '#12382B',
  outline: '#2A5546',
  disabled: '#3B6B5A',
  fill: '#32746D', // shapes only: not enough contrast for text
  danger: '#F49A8C',
  shade: 'rgba(1, 21, 2, 0.62)', // over the screen, behind a sheet
  // Old names, used by the screens not redesigned yet
  background: '#011502',
  surface: '#01200F',
  surfaceRaised: '#104F55',
  border: '#12382B',
  accent: '#9EC5AB',
} as const;

/** From no rank to Diamante. Only on the dark half. */
export const levelColors = [colors.textMuted, '#C2884E', '#B9C0CC', '#E8C547', '#7FD6D0', '#8EC5FF'];

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

/** Minimum touch target, in dp (plan: at least 48). Smaller drawings sit inside a taller Pressable. */
export const touchTarget = 48;

/** Side margin of the content, and its widest column (on wide windows it stays centred). */
export const gutter = 20;
export const maxWidth = 480;

/** Tabular digits so numbers don't shift width while typing. */
export const tabularNums = { fontVariant: ['tabular-nums' as const] };

export const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.sage,
    background: colors.ink,
    card: colors.sage,
    text: colors.ink,
    border: colors.sage,
  },
};

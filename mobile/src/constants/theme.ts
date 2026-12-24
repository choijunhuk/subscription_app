/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#14151A',
    /** 화면 배경: 아주 연한 회색-보라 */
    background: '#F4F5FA',
    /** 카드: 흰색 (그림자로 배경과 구분) */
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#EEF0FF',
    textSecondary: '#6B7280',
    /** 강조색 (버튼, 요약 카드, D-day 배지) */
    accent: '#5B5BF6',
    accentSoft: '#ECEDFF',
  },
  dark: {
    text: '#F5F6FA',
    background: '#0C0D12',
    backgroundElement: '#181A23',
    backgroundSelected: '#262A3D',
    textSecondary: '#9AA0AE',
    accent: '#8C8CFF',
    accentSoft: '#262A45',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

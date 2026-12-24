import '@/global.css';

import { Platform } from 'react-native';

// 통장 속지의 옅은 녹색 바탕에 먹색 글자, 결제가 임박한 날은 인주색으로 표시한다.
export const Colors = {
  light: {
    text: '#15243B',
    textSecondary: '#566770',
    background: '#E9F1EC',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#DCE8E1',
    line: '#DFE8E2',
    accent: '#0A7250',
    onAccent: '#FFFFFF',
    due: '#C4321C',
  },
  dark: {
    text: '#F2F7F4',
    textSecondary: '#9FB0A8',
    background: '#000000',
    backgroundElement: '#171D1A',
    backgroundSelected: '#28332D',
    line: '#28332D',
    accent: '#35BF8C',
    onAccent: '#00261A',
    due: '#FF8069',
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

import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const ACCENT = '#5B5BF6';

const TONE_COLOR = {
  info: ACCENT,
  success: '#2e9e5b',
  warning: '#d98a00',
  error: '#d64545',
} as const;

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
}) {
  const theme = useTheme();
  const isPrimary = variant === 'primary';
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isPrimary ? ACCENT : theme.backgroundElement,
          opacity: inactive ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}>
      {loading ? (
        <ActivityIndicator color={isPrimary ? '#ffffff' : theme.text} />
      ) : (
        <ThemedText style={[styles.buttonText, { color: isPrimary ? '#ffffff' : theme.text }]}>
          {title}
        </ThemedText>
      )}
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        placeholderTextColor={theme.textSecondary}
        {...props}
        style={[styles.input, { color: theme.text, backgroundColor: theme.background }, style]}
      />
    </View>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: keyof typeof TONE_COLOR;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: theme.backgroundElement, borderLeftColor: TONE_COLOR[tone] }]}>
      <ThemedText type="small">{children}</ThemedText>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement }, style]}>{children}</View>;
}

/** 강조 요약 카드 (이번 달 지출 등). 강조색 배경에 흰 글씨. */
export function HeroCard({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.hero, { backgroundColor: theme.accent }]}>{children}</View>;
}

export function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.choiceRow}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            onPress={() => onChange(o.value)}
            style={[styles.chip, { backgroundColor: selected ? ACCENT : theme.backgroundElement }]}>
            <ThemedText type="small" style={{ color: selected ? '#ffffff' : theme.text }}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  buttonText: {
    fontWeight: '600',
    fontSize: 16,
  },
  field: {
    gap: Spacing.one,
  },
  input: {
    minHeight: 46,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  notice: {
    borderLeftWidth: 4,
    borderRadius: 8,
    padding: Spacing.three,
  },
  card: {
    borderRadius: 20,
    padding: Spacing.three,
    shadowColor: '#1B1F3B',
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  hero: {
    borderRadius: 24,
    padding: Spacing.four,
    gap: Spacing.one,
    shadowColor: '#5B5BF6',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
  },
});

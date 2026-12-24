import type { ReactNode, Ref, RefObject } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
  type ViewProps,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const TONE_COLOR: Record<'info' | 'success' | 'warning' | 'error', ThemeColor> = {
  info: 'text',
  success: 'accent',
  warning: 'due',
  error: 'due',
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'large',
  disabled,
  loading,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  size?: 'large' | 'small';
  disabled?: boolean;
  loading?: boolean;
}) {
  const theme = useTheme();
  const isPrimary = variant === 'primary';
  const inactive = disabled || loading;
  const color = isPrimary ? theme.onAccent : theme.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      hitSlop={size === 'small' ? 4 : undefined}
      style={({ pressed }) => [
        styles.button,
        size === 'small' && styles.buttonSmall,
        {
          backgroundColor: isPrimary ? theme.accent : theme.backgroundSelected,
          opacity: inactive ? 0.45 : pressed ? 0.8 : 1,
        },
      ]}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <ThemedText style={[styles.buttonText, size === 'small' && styles.buttonTextSmall, { color }]}>{title}</ThemedText>
      )}
    </Pressable>
  );
}

type FieldProps = TextInputProps & {
  label: string;
  ref?: Ref<TextInputInstance>;
  /** Enter를 누르면 옮겨 갈 다음 칸. */
  next?: RefObject<TextInputInstance | null>;
};

export function Field({ label, style, next, ...props }: FieldProps) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        {...(next && { returnKeyType: 'next', submitBehavior: 'submit', onSubmitEditing: () => next.current?.focus() })}
        {...props}
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.line },
          style,
        ]}
      />
    </View>
  );
}

export function Notice({ tone = 'info', children }: { tone?: keyof typeof TONE_COLOR; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="small" themeColor={TONE_COLOR[tone]}>
        {children}
      </ThemedText>
    </View>
  );
}

/** 화면 아래쪽을 채우는 흰 면. 목록과 설정 항목을 올려놓는다. */
export function Sheet({ style, ...props }: ViewProps) {
  const theme = useTheme();
  return <View {...props} style={[styles.sheet, { backgroundColor: theme.backgroundElement }, style]} />;
}

export function Choice<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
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
            accessibilityState={{ selected, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={[styles.chip, { backgroundColor: selected ? theme.accent : theme.backgroundSelected }]}>
            <ThemedText type="small" style={{ color: selected ? theme.onAccent : theme.text }}>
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
    minHeight: 52,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  buttonSmall: { minHeight: 40, borderRadius: 10, paddingHorizontal: 14 },
  buttonText: { fontWeight: 700, fontSize: 17 },
  buttonTextSmall: { fontSize: 14, lineHeight: 20 },
  field: { gap: 6 },
  input: {
    minHeight: 50,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    fontSize: 17,
  },
  notice: { borderRadius: 12, borderCurve: 'continuous', paddingHorizontal: Spacing.three, paddingVertical: 12 },
  sheet: {
    flexGrow: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    paddingTop: Spacing.four,
  },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999 },
});

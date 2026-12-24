import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { localToday, makeDate } from '@/lib/backend';
import { formatDateKo } from '@/lib/format';

/** 'YYYY-MM-DD'를 기기 현지 시각의 정오로. 자정을 쓰면 시간대에 따라 하루가 밀릴 수 있다. */
function toDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return makeDate(y, m, d) ? new Date(y, m - 1, d, 12) : new Date();
}

/** 기기의 날짜 선택기로 고르는 칸. 이미 결제한 날짜만 고를 수 있다. */
export function DateField({
  label,
  value,
  onChange,
  highlighted,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  highlighted?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  if (Platform.OS === 'web') {
    return <Field label={`${label} (YYYY-MM-DD)`} value={value} onChangeText={onChange} />;
  }

  const picker = (
    <DateTimePicker
      mode="date"
      value={toDate(value)}
      maximumDate={new Date()}
      presentation={Platform.OS === 'android' ? 'dialog' : 'inline'}
      display={Platform.OS === 'android' ? undefined : 'compact'}
      locale="ko_KR"
      accentColor={theme.accent}
      positiveButton={{ label: '확인' }}
      negativeButton={{ label: '취소' }}
      onValueChange={(_event, date) => {
        setOpen(false);
        onChange(localToday(date));
      }}
      onDismiss={() => setOpen(false)}
    />
  );
  const border = highlighted ? { borderColor: theme.due, borderWidth: 2 } : { borderColor: theme.line };

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      {Platform.OS === 'android' ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${formatDateKo(value)}`}
            onPress={() => setOpen(true)}
            style={[styles.box, { backgroundColor: theme.backgroundElement }, border]}>
            <ThemedText style={styles.value}>{formatDateKo(value)}</ThemedText>
          </Pressable>
          {open && picker}
        </>
      ) : (
        <View style={[styles.box, styles.row, { backgroundColor: theme.backgroundElement }, border]}>{picker}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    minHeight: 50,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
  row: { alignItems: 'flex-start' },
  value: { fontSize: 17 },
});

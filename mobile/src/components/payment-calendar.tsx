import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ServiceLogo } from '@/components/service-logo';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { localToday, paymentCalendar } from '@/lib/backend';
import { formatDayKo } from '@/lib/format';
import type { SubView } from '@/lib/insights';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 앞으로 5주 동안 돈이 나가는 날에 서비스 로고를 올려놓은 달력. 결제일을 누르면 그 구독을 연다. */
export function PaymentCalendar({
  views,
  selectedId,
  onSelect,
}: {
  views: SubView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const theme = useTheme();
  const today = localToday();
  const weeks = useMemo(() => paymentCalendar(views, today), [views, today]);

  return (
    <View>
      <View style={styles.week} accessible={false}>
        {WEEKDAYS.map((w) => (
          <ThemedText key={w} themeColor="textSecondary" style={[styles.day, styles.number]}>
            {w}
          </ThemedText>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].date} style={[styles.week, styles.weekLine, { borderTopColor: theme.backgroundSelected }]}>
          {week.map(({ date, items }) => {
            const [, month, day] = date.split('-').map(Number);
            const isToday = date === today;
            const label = `${formatDayKo(date)}${isToday ? ', 오늘' : ''}${items.length > 0 ? `, ${items.map((i) => i.name).join(', ')} 결제` : ''}`;
            return (
              <Pressable
                key={date}
                accessible
                accessibilityLabel={label}
                accessibilityRole={items.length > 0 ? 'button' : undefined}
                disabled={items.length === 0}
                onPress={() => {
                  // 같은 날 결제가 여럿이면 누를 때마다 다음 구독으로 넘어간다.
                  const current = items.findIndex((i) => i.id === selectedId);
                  onSelect(items[(current + 1) % items.length].id);
                }}
                style={({ pressed }) => [styles.day, date < today && styles.past, pressed && styles.past]}>
                <View style={[styles.numberBox, isToday && { backgroundColor: theme.text }]}>
                  <ThemedText
                    style={[styles.number, items.length > 0 && styles.numberPaid, isToday && { color: theme.background }]}
                    themeColor={items.length > 0 ? 'text' : 'textSecondary'}>
                    {day === 1 ? `${month}/1` : day}
                  </ThemedText>
                </View>
                {items.length > 0 && (
                  <View>
                    <ServiceLogo serviceKey={items[0].serviceKey} name={items[0].name} size={38} />
                    {items.length > 1 && (
                      <View style={[styles.more, { backgroundColor: theme.text, borderColor: theme.background }]}>
                        <ThemedText style={[styles.moreText, { color: theme.background }]}>+{items.length - 1}</ThemedText>
                      </View>
                    )}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row' },
  weekLine: { borderTopWidth: 1, paddingTop: 5, paddingBottom: 7, marginTop: 1 },
  day: { flex: 1, alignItems: 'center', gap: 4 },
  past: { opacity: 0.4 },
  number: { fontSize: 13, lineHeight: 20, textAlign: 'center', fontVariant: ['tabular-nums'] },
  numberPaid: { fontWeight: 700 },
  numberBox: { minWidth: 26, height: 22, borderRadius: 11, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  more: { position: 'absolute', right: -7, bottom: -5, borderRadius: 10, borderWidth: 2, paddingHorizontal: 4 },
  moreText: { fontSize: 11, lineHeight: 14, fontWeight: 700 },
});

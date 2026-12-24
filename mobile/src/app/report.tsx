import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ServiceLogo } from '@/components/service-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Notice, Sheet } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import type { Report, Totals } from '@/lib/backend';
import { describeError } from '@/lib/errors';
import { fetchPayments, fetchSubscriptions } from '@/lib/data';
import { CATEGORY_LABEL, formatMoney } from '@/lib/format';
import { recentReport } from '@/lib/insights';
import { useTheme } from '@/hooks/use-theme';

const BAR_MAX_HEIGHT = 140;

/** 통화별 합계를 한 줄로. 통화끼리 더하지 않는다. */
function totalsText(totals: Totals): string {
  const parts = Object.entries(totals).map(([currency, amount]) => formatMoney(amount, currency));
  return parts.length === 0 ? '없음' : parts.join(' + ');
}

export default function ReportScreen() {
  const theme = useTheme();
  const [report, setReport] = useState<Report | null>(null);
  const [serviceKeys, setServiceKeys] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, p] = await Promise.all([fetchSubscriptions(), fetchPayments()]);
      setReport(recentReport(s, p));
      setServiceKeys(Object.fromEntries(s.map((sub) => [sub.id, sub.service_key])));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  // 막대 높이는 원화 합계 기준. 원화 기록이 없는 달은 0으로 둔다.
  const krwMax = report ? Math.max(1, ...report.monthly.map((m) => m.totals.KRW ?? 0)) : 1;
  const serviceMax = report ? Math.max(1, ...report.services.map((x) => x.totals.KRW ?? 0)) : 1;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.top}>
            <View>
              <ThemedText themeColor="textSecondary">최근 6개월 동안 쓴 구독료</ThemedText>
              <ThemedText style={styles.total}>{report ? totalsText(report.totals) : ' '}</ThemedText>
            </View>

            {error && <Notice tone="error">{error}</Notice>}
            {loading && !report && <ActivityIndicator />}

            {report && (
              <View>
                <View style={styles.chart}>
                  {report.monthly.map((m) => {
                    const krw = m.totals.KRW ?? 0;
                    const height = Math.max(krw > 0 ? 4 : 0, (krw / krwMax) * BAR_MAX_HEIGHT);
                    const month = `${Number(m.month.slice(5))}월`;
                    return (
                      <View
                        key={m.month}
                        accessible
                        accessibilityLabel={`${month} ${formatMoney(krw, 'KRW')}${m.estimated ? ', 예상 포함' : ''}`}
                        style={styles.barCol}>
                        <ThemedText type="smallBold" style={styles.barValue}>
                          {krw > 0 ? `${(krw / 10000).toFixed(1)}만` : ''}
                        </ThemedText>
                        <View
                          style={[
                            styles.bar,
                            { height, borderColor: theme.accent, backgroundColor: m.estimated ? 'transparent' : theme.accent },
                          ]}
                        />
                        <ThemedText type="small" themeColor="textSecondary">
                          {month}
                        </ThemedText>
                      </View>
                    );
                  })}
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  원화 결제만 그렸어요.
                  {report.monthly.some((m) => m.estimated) ? ' 속이 빈 막대는 결제 기록이 없어 예상한 금액이 들어 있어요.' : ''}
                </ThemedText>
              </View>
            )}
          </View>

          {report && (
            <Sheet style={styles.sheet}>
              <ThemedText style={styles.heading}>서비스별</ThemedText>
              {report.services.length === 0 && (
                <ThemedText themeColor="textSecondary">구독을 추가하면 여기에 서비스별 금액이 나와요.</ThemedText>
              )}
              {report.services.map((s) => (
                <View key={s.subscription_id} style={styles.service}>
                  <ServiceLogo serviceKey={serviceKeys[s.subscription_id]} name={s.name} size={48} />
                  <View style={styles.flex}>
                    <View style={styles.line}>
                      <ThemedText style={styles.name}>{s.name}</ThemedText>
                      <ThemedText style={styles.name}>{totalsText(s.totals)}</ThemedText>
                    </View>
                    {s.totals.KRW !== undefined && (
                      <View style={[styles.meterTrack, { backgroundColor: theme.backgroundSelected }]}>
                        <View
                          style={[styles.meter, { backgroundColor: theme.accent, width: `${(s.totals.KRW / serviceMax) * 100}%` }]}
                        />
                      </View>
                    )}
                  </View>
                </View>
              ))}

              {report.categories.length > 0 && <ThemedText style={[styles.heading, styles.next]}>종류별</ThemedText>}
              {report.categories.map((c) => (
                <View key={c.category} style={[styles.line, styles.category]}>
                  <ThemedText>{CATEGORY_LABEL[c.category as keyof typeof CATEGORY_LABEL] ?? c.category}</ThemedText>
                  <ThemedText style={styles.name}>{totalsText(c.totals)}</ThemedText>
                </View>
              ))}
            </Sheet>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flexGrow: 1 },
  flex: { flex: 1 },
  top: { paddingHorizontal: 20, paddingTop: Spacing.three, paddingBottom: 20, gap: 20 },
  total: { fontSize: 32, lineHeight: 42, fontWeight: 800, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 12 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barValue: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  bar: { width: '100%', borderRadius: 6, borderCurve: 'continuous', borderWidth: 2 },
  sheet: { paddingBottom: BottomTabInset + Spacing.five },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: 700, marginBottom: Spacing.two },
  next: { marginTop: Spacing.five },
  service: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  name: { flexShrink: 1, fontSize: 16, lineHeight: 24, fontWeight: 700, fontVariant: ['tabular-nums'] },
  category: { paddingVertical: Spacing.two },
  meterTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 6 },
  meter: { height: 8, borderRadius: 4 },
});

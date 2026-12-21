import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ACCENT, Card, Notice } from '@/components/ui';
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, p] = await Promise.all([fetchSubscriptions(), fetchPayments()]);
      setReport(recentReport(s, p));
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

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">리포트</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            최근 6개월 구독 지출 (구독에 묶인 결제 기준)
          </ThemedText>

          {error && <Notice tone="error">{error}</Notice>}

          {loading && !report && (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          )}

          {report && (
            <>
              <Card>
                <ThemedText type="small" themeColor="textSecondary">
                  기간 합계
                </ThemedText>
                <ThemedText type="title" style={styles.bigNumber}>
                  {totalsText(report.totals)}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  통화별로 따로 계산합니다. 환율 환산은 하지 않습니다.
                </ThemedText>
              </Card>

              <Card>
                <ThemedText type="smallBold">월별 지출 (원화)</ThemedText>
                <View style={styles.chart}>
                  {report.monthly.map((m) => {
                    const krw = m.totals.KRW ?? 0;
                    const height = Math.max(krw > 0 ? 4 : 0, (krw / krwMax) * BAR_MAX_HEIGHT);
                    return (
                      <View key={m.month} style={styles.barCol}>
                        <ThemedText type="small" style={styles.barValue}>
                          {krw > 0 ? Math.round(krw / 1000) + 'k' : ''}
                        </ThemedText>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.bar,
                              {
                                height,
                                backgroundColor: m.estimated ? theme.backgroundSelected : ACCENT,
                              },
                            ]}
                          />
                        </View>
                        <ThemedText type="small" themeColor="textSecondary">
                          {Number(m.month.slice(5))}월
                        </ThemedText>
                        {m.estimated && (
                          <ThemedText type="small" themeColor="textSecondary" style={styles.estimated}>
                            예상
                          </ThemedText>
                        )}
                      </View>
                    );
                  })}
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {'“예상”은 결제 기록이 없어 구독 금액으로 추정한 달입니다.'}
                </ThemedText>
              </Card>

              <Card>
                <ThemedText type="smallBold">서비스별</ThemedText>
                {report.services.length === 0 && (
                  <ThemedText type="small" themeColor="textSecondary">
                    기록이 없습니다.
                  </ThemedText>
                )}
                {report.services.map((s) => {
                  const krw = s.totals.KRW ?? 0;
                  const max = Math.max(1, ...report.services.map((x) => x.totals.KRW ?? 0));
                  return (
                    <View key={s.subscription_id} style={styles.serviceRow}>
                      <View style={styles.serviceHead}>
                        <ThemedText type="small">{s.name}</ThemedText>
                        <ThemedText type="small">{totalsText(s.totals)}</ThemedText>
                      </View>
                      <View style={[styles.meterTrack, { backgroundColor: theme.backgroundSelected }]}>
                        <View style={[styles.meter, { width: `${(krw / max) * 100}%` }]} />
                      </View>
                    </View>
                  );
                })}
              </Card>

              <Card>
                <ThemedText type="smallBold">카테고리별</ThemedText>
                {report.categories.length === 0 && (
                  <ThemedText type="small" themeColor="textSecondary">
                    기록이 없습니다.
                  </ThemedText>
                )}
                {report.categories.map((c) => (
                  <View key={c.category} style={styles.serviceHead}>
                    <ThemedText type="small">
                      {CATEGORY_LABEL[c.category as keyof typeof CATEGORY_LABEL] ?? c.category}
                    </ThemedText>
                    <ThemedText type="small">{totalsText(c.totals)}</ThemedText>
                  </View>
                ))}
              </Card>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  center: { alignItems: 'center', paddingTop: Spacing.six },
  bigNumber: { fontSize: 28, lineHeight: 36, marginVertical: Spacing.one },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginVertical: Spacing.three,
    gap: Spacing.one,
  },
  barCol: { flex: 1, alignItems: 'center', gap: Spacing.half },
  barValue: { fontSize: 11, lineHeight: 14 },
  barTrack: { height: BAR_MAX_HEIGHT, justifyContent: 'flex-end', width: '70%' },
  bar: { width: '100%', borderRadius: 6 },
  estimated: { fontSize: 11, lineHeight: 14 },
  serviceRow: { gap: Spacing.one, marginTop: Spacing.two },
  serviceHead: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, marginTop: Spacing.one },
  meterTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  meter: { height: 8, borderRadius: 4, backgroundColor: ACCENT },
});

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandTile } from '@/components/brand-tile';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Card, HeroCard, Notice } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Report, Totals } from '@/lib/backend';
import { fetchPayments, fetchSubscriptions } from '@/lib/data';
import { describeError } from '@/lib/errors';
import { CATEGORY_LABEL, formatMoney } from '@/lib/format';
import { recentReport } from '@/lib/insights';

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
  // 리포트 행에 로고를 붙이려고 구독 id → 서비스 키를 따로 보관한다.
  const [serviceKeys, setServiceKeys] = useState<Record<string, string | null>>({});

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, p] = await Promise.all([fetchSubscriptions(), fetchPayments()]);
      setReport(recentReport(s, p));
      setServiceKeys(Object.fromEntries(s.map((r) => [r.id, r.service_key])));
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
          <View style={styles.header}>
            <ThemedText type="title" style={styles.pageTitle}>
              리포트
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              최근 6개월 구독 지출
            </ThemedText>
          </View>

          {error && <Notice tone="error">{error}</Notice>}

          {loading && !report && (
            <View style={styles.center}>
              <ActivityIndicator />
            </View>
          )}

          {report && (
            <>
              <HeroCard>
                <Text style={styles.heroLabel}>6개월 합계</Text>
                <Text style={styles.heroAmount} numberOfLines={2}>
                  {totalsText(report.totals)}
                </Text>
                <Text style={styles.heroSub}>통화별로 따로 계산합니다. 환율 환산은 하지 않아요.</Text>
              </HeroCard>

              <Card>
                <ThemedText type="smallBold">월별 지출 (원화)</ThemedText>
                <View style={styles.chart}>
                  {report.monthly.map((m) => {
                    const krw = m.totals.KRW ?? 0;
                    const height = Math.max(krw > 0 ? 6 : 0, (krw / krwMax) * BAR_MAX_HEIGHT);
                    return (
                      <View key={m.month} style={styles.barCol}>
                        <Text style={[styles.barValue, { color: theme.textSecondary }]}>
                          {krw > 0 ? `${Math.round(krw / 1000)}k` : ''}
                        </Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.bar,
                              {
                                height,
                                backgroundColor: m.estimated ? theme.accentSoft : theme.accent,
                              },
                            ]}
                          />
                        </View>
                        <Text style={[styles.monthText, { color: theme.textSecondary }]}>{Number(m.month.slice(5))}월</Text>
                        {m.estimated && <Text style={[styles.estimated, { color: theme.accent }]}>예상</Text>}
                      </View>
                    );
                  })}
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {'“예상”은 결제 기록이 없어 구독 금액으로 추정한 달이에요.'}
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
                  return (
                    <View key={s.subscription_id} style={styles.serviceRow}>
                      <BrandTile serviceKey={serviceKeys[s.subscription_id]} name={s.name} category={s.category} size={36} />
                      <View style={styles.flex}>
                        <View style={styles.serviceHead}>
                          <ThemedText type="smallBold" numberOfLines={1} style={styles.flex}>
                            {s.name}
                          </ThemedText>
                          <ThemedText type="small">{totalsText(s.totals)}</ThemedText>
                        </View>
                        <View style={[styles.meterTrack, { backgroundColor: theme.background }]}>
                          <View style={[styles.meter, { width: `${(krw / serviceMax) * 100}%`, backgroundColor: theme.accent }]} />
                        </View>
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
                  <View key={c.category} style={styles.catRow}>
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
  header: { paddingTop: Spacing.two, gap: Spacing.half },
  pageTitle: { fontSize: 34, lineHeight: 40 },
  center: { alignItems: 'center', paddingTop: Spacing.six },
  heroLabel: { color: '#FFFFFF', opacity: 0.85, fontSize: 14, fontWeight: '600' },
  heroAmount: { color: '#FFFFFF', fontSize: 28, lineHeight: 36, fontWeight: '800', letterSpacing: -0.3 },
  heroSub: { color: '#FFFFFF', opacity: 0.8, fontSize: 13, lineHeight: 18 },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginVertical: Spacing.three,
    gap: Spacing.one,
  },
  barCol: { flex: 1, alignItems: 'center', gap: Spacing.half },
  barValue: { fontSize: 11, lineHeight: 14, fontWeight: '600' },
  barTrack: { height: BAR_MAX_HEIGHT, justifyContent: 'flex-end', width: '70%' },
  bar: { width: '100%', borderRadius: 8 },
  monthText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  estimated: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginTop: Spacing.three },
  flex: { flex: 1 },
  serviceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  meterTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: Spacing.one },
  meter: { height: 8, borderRadius: 4 },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, marginTop: Spacing.two },
});

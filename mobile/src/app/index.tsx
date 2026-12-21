import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ACCENT, Button, Card, Notice } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import type { SubscriptionCandidate } from '@/lib/backend';
import { isDemoMode } from '@/lib/config';
import { describeError } from '@/lib/errors';
import { fetchPayments, fetchSubscriptions, saveCandidate, updateSubscription } from '@/lib/data';
import { CATEGORY_LABEL, CYCLE_LABEL, formatDateKo, formatMoney } from '@/lib/format';
import { activeSubscriptionViews, monthlyKrwEstimate, pendingCandidates, type SubView } from '@/lib/insights';
import { syncPaymentReminders } from '@/lib/notifications';
import { useTheme } from '@/hooks/use-theme';

// 알림 기간을 누를 때마다 바뀌는 순서.
const NOTIFY_CYCLE: (number | null)[] = [1, 3, 7, null];
const notifyLabel = (days: number | null) => (days === null ? '알림 끔' : `${days}일 전 알림`);

export default function SubscriptionsScreen() {
  const theme = useTheme();
  const [views, setViews] = useState<SubView[]>([]);
  const [candidates, setCandidates] = useState<SubscriptionCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelArmed, setCancelArmed] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, p] = await Promise.all([fetchSubscriptions(), fetchPayments()]);
      const nextViews = activeSubscriptionViews(s);
      setViews(nextViews);
      setCandidates(pendingCandidates(p, s));
      // 알림 예약 실패가 화면 로딩을 막지 않도록 따로 처리한다.
      syncPaymentReminders(nextViews).catch(() => undefined);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void load();
    }, [load]),
  );

  async function run(id: string, action: () => Promise<void>) {
    setBusyId(id);
    try {
      await action();
      await load();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusyId(null);
    }
  }

  const estimate = monthlyKrwEstimate(views);

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.header}>
        <View>
          <ThemedText type="subtitle">구독</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            사용 중 {views.length}개
          </ThemedText>
        </View>
      </View>

      {isDemoMode && (
        <Notice tone="info">데모 모드입니다. 샘플 데이터로 동작하며, 앱을 닫으면 변경 내용은 사라집니다.</Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          한 달 예상 지출 (원화 구독 기준)
        </ThemedText>
        <ThemedText type="title" style={styles.summaryNumber}>
          {formatMoney(estimate.total, 'KRW')}
        </ThemedText>
        {estimate.excludedCurrencies.length > 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            {estimate.excludedCurrencies.join(', ')} 구독은 환율 계산이 없어 제외했습니다.
          </ThemedText>
        )}
      </Card>

      {candidates.length > 0 && (
        <View style={styles.section}>
          <ThemedText type="smallBold">구독 후보 {candidates.length}개</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            반복해서 결제된 내역입니다. 구독이 맞으면 확정하고, 아니면 제외하세요.
          </ThemedText>
          {candidates.map((c) => (
            <Card key={c.merchant_key}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold">{c.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {CYCLE_LABEL[c.billing_cycle]} · {c.count}회 결제 · 최근 {formatDateKo(c.anchor_date)}
                    {c.confidence === 'medium' ? ' · 확인 필요' : ''}
                  </ThemedText>
                </View>
                <ThemedText type="smallBold">{formatMoney(c.amount, c.currency)}</ThemedText>
              </View>
              <View style={styles.actions}>
                <View style={styles.flex}>
                  <Button
                    title="구독 확정"
                    loading={busyId === c.merchant_key}
                    disabled={busyId !== null}
                    onPress={() => run(c.merchant_key, () => saveCandidate(c, 'active'))}
                  />
                </View>
                <View style={styles.flex}>
                  <Button
                    title="제외"
                    variant="secondary"
                    disabled={busyId !== null}
                    onPress={() => run(c.merchant_key, () => saveCandidate(c, 'excluded'))}
                  />
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}

      <ThemedText type="smallBold" style={styles.sectionTitle}>
        내 구독
      </ThemedText>
    </View>
  );

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <FlatList
          data={views}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
            />
          }
          ListEmptyComponent={
            loading ? (
              <View style={styles.empty}>
                <ActivityIndicator />
              </View>
            ) : error ? <View /> : (
              <View style={styles.empty}>
                <ThemedText type="smallBold">아직 구독이 없습니다</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  추가 탭에서 결제 문자를 붙여넣거나, 위의 구독 후보를 확정해 보세요.
                </ThemedText>
              </View>
            )
          }
          renderItem={({ item }) => {
            const next = NOTIFY_CYCLE[(NOTIFY_CYCLE.indexOf(item.notifyDays) + 1) % NOTIFY_CYCLE.length];
            return (
              <Card>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{item.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {CATEGORY_LABEL[item.category as keyof typeof CATEGORY_LABEL] ?? item.category} · {CYCLE_LABEL[item.cycle]}
                      {item.cardLast4 ? ` · 끝 ${item.cardLast4}` : ''}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      다음 결제 {formatDateKo(item.nextBillingOn)}
                    </ThemedText>
                  </View>
                  <View style={styles.right}>
                    <ThemedText type="smallBold">{formatMoney(item.amount, item.currency)}</ThemedText>
                    <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
                      <ThemedText type="small">{item.dDay === 0 ? '오늘' : `D-${item.dDay}`}</ThemedText>
                    </View>
                  </View>
                </View>

                <View style={styles.footer}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId !== null}
                    onPress={() => run(item.id, () => updateSubscription(item.id, { notify_days_before: next }))}
                    style={[styles.chip, { backgroundColor: theme.backgroundElement }]}>
                    <ThemedText type="small" style={{ color: item.notifyDays === null ? theme.textSecondary : ACCENT }}>
                      {notifyLabel(item.notifyDays)}
                    </ThemedText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId !== null}
                    onPress={() => {
                      if (cancelArmed !== item.id) {
                        setCancelArmed(item.id);
                        return;
                      }
                      setCancelArmed(null);
                      void run(item.id, () => updateSubscription(item.id, { status: 'cancelled' }));
                    }}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {cancelArmed === item.id ? '한 번 더 누르면 해지' : '해지'}
                    </ThemedText>
                  </Pressable>
                </View>
              </Card>
            );
          }}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBlock: { gap: Spacing.three, paddingBottom: Spacing.three },
  header: { paddingTop: Spacing.two },
  list: {
    paddingHorizontal: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    flexGrow: 1,
  },
  separator: { height: Spacing.two },
  section: { gap: Spacing.two },
  sectionTitle: { marginTop: Spacing.two },
  summaryNumber: { fontSize: 32, lineHeight: 40, marginVertical: Spacing.one },
  row: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1, gap: Spacing.half },
  right: { alignItems: 'flex-end', gap: Spacing.two },
  badge: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.half, borderRadius: 999 },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.three },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.three,
  },
  chip: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: 999 },
  empty: { alignItems: 'center', gap: Spacing.two, paddingTop: Spacing.six },
  center: { textAlign: 'center' },
});

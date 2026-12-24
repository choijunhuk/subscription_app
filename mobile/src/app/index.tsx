import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PaymentCalendar } from '@/components/payment-calendar';
import { ServiceLogo } from '@/components/service-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Choice, Notice, Sheet } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useReminderPermission } from '@/hooks/use-reminder-permission';
import { useTheme } from '@/hooks/use-theme';
import type { SubscriptionCandidate } from '@/lib/backend';
import { fetchPayments, fetchSubscriptions, saveCandidate, updateSubscription } from '@/lib/data';
import { describeError } from '@/lib/errors';
import { formatDayKo, formatDaysLeft, formatMoney } from '@/lib/format';
import { activeSubscriptionViews, monthlyKrwEstimate, pendingCandidates, type SubView } from '@/lib/insights';
import { logReminderError, syncPaymentReminders } from '@/lib/notifications';

const NOTIFY_OPTIONS = [
  { value: 'off', label: '끄기' },
  { value: '0', label: '당일' },
  { value: '1', label: '1일 전' },
  { value: '3', label: '3일 전' },
  { value: '7', label: '7일 전' },
];

function notifyLabel(days: number | null): string {
  if (days === null) return '알림 꺼짐';
  return days === 0 ? '당일 알림' : `${days}일 전 알림`;
}

export default function SubscriptionsScreen() {
  const theme = useTheme();
  const [views, setViews] = useState<SubView[]>([]);
  const [candidates, setCandidates] = useState<SubscriptionCandidate[]>([]);
  const { permission, request } = useReminderPermission();
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [cancelArmed, setCancelArmed] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, p] = await Promise.all([fetchSubscriptions(), fetchPayments()]);
      setViews(activeSubscriptionViews(s));
      setCandidates(pendingCandidates(p, s));
      setLoaded(true);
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

  // 구독이 바뀌거나 알림을 허용하면 다시 예약한다. 예약이 실패해도 화면은 그대로 쓸 수 있다.
  // 목록을 한 번도 못 읽었으면(오프라인 등) 기존 예약을 지우지 않도록 건너뛴다.
  useEffect(() => {
    if (permission === 'granted' && loaded) syncPaymentReminders(views).catch(logReminderError);
  }, [permission, views, loaded]);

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

  /** 권한을 아직 안 물었으면 묻고, 이미 거부했으면 기기 설정을 연다. */
  async function enableReminders() {
    try {
      if (permission === 'denied') {
        await Linking.openSettings();
        return;
      }
      await request();
    } catch (e) {
      setError(describeError(e));
    }
  }

  async function changeNotify(view: SubView, value: string) {
    const days = value === 'off' ? null : Number(value);
    if (days !== null && permission === 'undetermined') await enableReminders();
    await run(view.id, () => updateSubscription(view.id, { notify_days_before: days }));
  }

  const estimate = monthlyKrwEstimate(views);
  const needsPermission =
    (permission === 'undetermined' || permission === 'denied') && views.some((v) => v.notifyDays !== null);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
            />
          }>
          <View style={styles.top}>
            <View>
              <ThemedText themeColor="textSecondary">매달 나가는 구독료</ThemedText>
              <ThemedText style={styles.total}>{formatMoney(estimate.total, 'KRW')}</ThemedText>
              {estimate.excludedCurrencies.length > 0 && (
                <ThemedText type="small" themeColor="textSecondary">
                  {estimate.excludedCurrencies.join(', ')} 결제는 빼고 계산했어요.
                </ThemedText>
              )}
            </View>
            {error && <Notice tone="error">{error}</Notice>}
            <PaymentCalendar views={views} />
          </View>

          <Sheet style={styles.sheet}>
            {needsPermission && (
              <View style={[styles.prompt, { backgroundColor: theme.background }]}>
                <ThemedText type="small" style={styles.flex}>
                  알림이 꺼져 있어서 결제 전에 알려드릴 수 없어요.
                </ThemedText>
                <Button size="small" title={permission === 'denied' ? '설정 열기' : '알림 켜기'} onPress={enableReminders} />
              </View>
            )}

            {candidates.map((c) => (
              <View key={c.merchant_key} style={[styles.candidate, { borderColor: theme.accent }]}>
                <View style={styles.row}>
                  <ServiceLogo serviceKey={c.service_key} name={c.name} />
                  <View style={styles.flex}>
                    <ThemedText style={styles.name}>{c.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatMoney(c.amount, c.currency)}씩 {c.count}번 결제했어요. 구독인가요?
                    </ThemedText>
                  </View>
                </View>
                <View style={styles.actions}>
                  <View style={styles.flex}>
                    <Button
                      size="small"
                      variant="secondary"
                      title="아니에요"
                      disabled={busyId !== null}
                      onPress={() => run(c.merchant_key, () => saveCandidate(c, 'excluded'))}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Button
                      size="small"
                      title="구독 추가"
                      loading={busyId === c.merchant_key}
                      disabled={busyId !== null}
                      onPress={() => run(c.merchant_key, () => saveCandidate(c, 'active'))}
                    />
                  </View>
                </View>
              </View>
            ))}

            {views.length > 0 && <ThemedText style={styles.heading}>구독 {views.length}개</ThemedText>}

            {views.map((item, index) => {
              const open = openId === item.id;
              return (
                <View key={item.id} style={index > 0 && { borderTopWidth: 1, borderTopColor: theme.line }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityHint="알림과 해지를 설정합니다"
                    onPress={() => {
                      setOpenId(open ? null : item.id);
                      setCancelArmed(false);
                    }}
                    style={({ pressed }) => [styles.row, styles.item, pressed && styles.pressed]}>
                    <ServiceLogo serviceKey={item.serviceKey} name={item.name} />
                    <View style={styles.flex}>
                      <ThemedText style={styles.name}>{item.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {formatDayKo(item.nextBillingOn)}, {notifyLabel(item.notifyDays)}
                      </ThemedText>
                    </View>
                    <View style={styles.right}>
                      <ThemedText style={styles.amount}>{formatMoney(item.amount, item.currency)}</ThemedText>
                      <ThemedText type="smallBold" themeColor={item.dDay <= 3 ? 'due' : 'textSecondary'}>
                        {formatDaysLeft(item.dDay)}
                      </ThemedText>
                    </View>
                  </Pressable>

                  {open && (
                    <View style={styles.detail}>
                      <ThemedText type="small" themeColor="textSecondary">
                        {item.cycle === 'yearly' ? '매년' : '매달'} 결제
                        {item.cardLast4 ? `, 카드 끝자리 ${item.cardLast4}` : ''}
                      </ThemedText>
                      <ThemedText type="smallBold">언제 알려드릴까요?</ThemedText>
                      <Choice
                        options={NOTIFY_OPTIONS}
                        value={item.notifyDays === null ? 'off' : String(item.notifyDays)}
                        disabled={busyId !== null}
                        onChange={(v) => void changeNotify(item, v)}
                      />
                      <Button
                        size="small"
                        variant="secondary"
                        title={cancelArmed ? '한 번 더 누르면 해지로 표시돼요' : '해지했어요'}
                        disabled={busyId !== null}
                        onPress={() => {
                          if (!cancelArmed) {
                            setCancelArmed(true);
                            return;
                          }
                          setCancelArmed(false);
                          setOpenId(null);
                          void run(item.id, () => updateSubscription(item.id, { status: 'cancelled' }));
                        }}
                      />
                    </View>
                  )}
                </View>
              );
            })}

            {views.length === 0 && loading && <ActivityIndicator style={styles.empty} />}
            {views.length === 0 && !loading && !error && (
              <View style={styles.empty}>
                <ThemedText style={styles.name}>아직 구독이 없어요</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  추가 탭에서 서비스를 고르거나 결제 문자를 붙여넣어 보세요.
                </ThemedText>
              </View>
            )}
          </Sheet>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flexGrow: 1 },
  top: { paddingHorizontal: 20, paddingTop: Spacing.three, paddingBottom: 20, gap: 20 },
  total: { fontSize: 40, lineHeight: 50, fontWeight: 800, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  sheet: { paddingBottom: BottomTabInset + Spacing.five },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: 700, marginBottom: Spacing.one },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 12,
    paddingLeft: Spacing.three,
    marginBottom: 20,
  },
  candidate: { borderWidth: 1.5, borderRadius: 20, borderCurve: 'continuous', padding: 14, gap: 14, marginBottom: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  item: { paddingVertical: 14 },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
  name: { fontSize: 17, lineHeight: 24, fontWeight: 700 },
  amount: { fontSize: 17, lineHeight: 24, fontWeight: 700, fontVariant: ['tabular-nums'] },
  right: { alignItems: 'flex-end' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  detail: { gap: 12, paddingBottom: 20 },
  empty: { alignItems: 'center', gap: Spacing.one, paddingTop: Spacing.five },
  center: { textAlign: 'center' },
});

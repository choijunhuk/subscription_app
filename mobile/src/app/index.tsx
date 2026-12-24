import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditSubscription } from '@/components/edit-subscription';
import { PaymentCalendar } from '@/components/payment-calendar';
import { ServiceLogo } from '@/components/service-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Choice, Notice, Sheet } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useReminderPermission } from '@/hooks/use-reminder-permission';
import { useTheme } from '@/hooks/use-theme';
import { findOverlaps, monthlyTotals, myShare, type PriceIncrease, yearlyCost } from '@/lib/backend';
import { fetchPayments, fetchSubscriptions, linkPayments, saveCandidate, type SubscriptionRowT, updateSubscription } from '@/lib/data';
import { describeError } from '@/lib/errors';
import { CATEGORY_LABEL, formatDayKo, formatDaysLeft, formatMoney, formatTotals } from '@/lib/format';
import { activeSubscriptionViews, type PendingCandidate, pendingCandidates, recentIncreases, type SubView, toKrw } from '@/lib/insights';
import { logReminderError, syncPaymentReminders } from '@/lib/notifications';
import { fetchKrwRates, type Rates } from '@/lib/rates';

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
  const [candidates, setCandidates] = useState<PendingCandidate[]>([]);
  const { permission, request } = useReminderPermission();
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<SubView | null>(null);
  const [cancelled, setCancelled] = useState<SubscriptionRowT[]>([]);
  const [showCancelled, setShowCancelled] = useState(false);
  /** 방금 해지한 구독. 절약 금액과 되돌리기를 보여 준다. */
  const [justCancelled, setJustCancelled] = useState<SubView | null>(null);
  const [increases, setIncreases] = useState<Record<string, PriceIncrease>>({});
  const [rates, setRates] = useState<Rates>({});
  const scroll = useRef<ScrollViewInstance>(null);
  const sheetY = useRef(0);
  const rowY = useRef<Record<string, number>>({});
  const pendingRow = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [s, p] = await Promise.all([fetchSubscriptions(), fetchPayments()]);
      const active = activeSubscriptionViews(s);
      setViews(active);
      setCancelled(s.filter((row) => row.status === 'cancelled'));
      setIncreases(recentIncreases(active, p));
      // 환율은 있으면 좋은 정보라 기다리지 않는다. 못 받으면 통화별로 나눠 보여 준다.
      void fetchKrwRates(active.map((v) => v.currency)).then(setRates);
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

  function scrollToRow(id: string) {
    scroll.current?.scrollTo({ y: sheetY.current + (rowY.current[id] ?? 0) - 12, animated: true });
  }

  /** 달력에서 고른 구독을 펼치고 그 자리로 내려간다. */
  function openFromCalendar(id: string) {
    if (id === openId) {
      scrollToRow(id);
      return;
    }
    // 펼쳐서 내용이 길어진 뒤에 내려가야 끝까지 간다. 그 줄의 onLayout에서 이어진다.
    pendingRow.current = id;
    setOpenId(id);
  }

  async function cancel(view: SubView) {
    setOpenId(null);
    await run(view.id, async () => {
      await updateSubscription(view.id, { status: 'cancelled' });
      setJustCancelled(view);
    });
  }

  async function restore(id: string) {
    await run(id, async () => {
      await updateSubscription(id, { status: 'active' });
      setJustCancelled(null);
    });
  }

  const totals = monthlyTotals(views);
  const foreign = Object.keys(totals).filter((c) => rates[c]);
  const overlaps = findOverlaps(views);
  const needsPermission =
    (permission === 'undetermined' || permission === 'denied') && views.some((v) => v.notifyDays !== null);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView
          ref={scroll}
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
              <ThemedText style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                {views.length === 0 ? formatMoney(0, 'KRW') : formatTotals(toKrw(totals, rates))}
              </ThemedText>
              {foreign.map((currency) => (
                <ThemedText key={currency} type="small" themeColor="textSecondary">
                  {formatMoney(totals[currency], currency)}는 {formatDayKo(rates[currency].date)} 환율 {formatMoney(rates[currency].krw, 'KRW')}으로 계산했어요.
                </ThemedText>
              ))}
            </View>
            {error && <Notice tone="error">{error}</Notice>}
            <PaymentCalendar views={views} selectedId={openId} onSelect={openFromCalendar} />
          </View>

          <Sheet style={styles.sheet} onLayout={(e) => (sheetY.current = e.nativeEvent.layout.y)}>
            {justCancelled && (
              <View style={[styles.prompt, { backgroundColor: theme.background }]}>
                <ThemedText type="small" style={styles.flex}>
                  {justCancelled.name} 해지로 1년에 {formatMoney(yearlyCost(justCancelled), justCancelled.currency)} 아껴요.
                </ThemedText>
                <Button size="small" variant="secondary" title="되돌리기" disabled={busyId !== null} onPress={() => void restore(justCancelled.id)} />
              </View>
            )}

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
                      onPress={() =>
                        run(c.merchant_key, () =>
                          c.cancelledId ? linkPayments(c.cancelledId, c.payment_ids) : saveCandidate(c, 'excluded'),
                        )
                      }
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

            {overlaps.map((o) => (
              <View key={o.category} style={[styles.prompt, { backgroundColor: theme.background }]}>
                <View style={styles.logos}>
                  {o.items.slice(0, 3).map((v) => (
                    <ServiceLogo key={v.id} serviceKey={v.serviceKey} name={v.name} size={32} />
                  ))}
                </View>
                <ThemedText type="small" style={styles.flex}>
                  {CATEGORY_LABEL[o.category as keyof typeof CATEGORY_LABEL] ?? o.category} {o.items.length}개에 매달 {formatTotals(o.totals)} 쓰고 있어요.
                </ThemedText>
              </View>
            ))}

            {views.length > 0 && <ThemedText style={styles.heading}>구독 {views.length}개</ThemedText>}

            {views.map((item, index) => {
              const open = openId === item.id;
              const increase = increases[item.id];
              return (
                <View
                  key={item.id}
                  onLayout={(e) => {
                    rowY.current[item.id] = e.nativeEvent.layout.y;
                    if (pendingRow.current !== item.id) return;
                    pendingRow.current = null;
                    scrollToRow(item.id);
                  }}
                  style={index > 0 && { borderTopWidth: 1, borderTopColor: theme.line }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityHint="알림, 수정, 해지를 엽니다"
                    onPress={() => setOpenId(open ? null : item.id)}
                    style={({ pressed }) => [styles.row, styles.item, pressed && styles.pressed]}>
                    <ServiceLogo serviceKey={item.serviceKey} name={item.name} />
                    <View style={styles.flex}>
                      <ThemedText style={styles.name}>{item.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {formatDayKo(item.nextBillingOn)}, {notifyLabel(item.notifyDays)}
                      </ThemedText>
                      {increase && (
                        <ThemedText type="smallBold" themeColor="due">
                          {formatMoney(myShare({ ...item, amount: increase.to - increase.from }), increase.currency)} 올랐어요
                        </ThemedText>
                      )}
                    </View>
                    <View style={styles.right}>
                      <ThemedText style={styles.amount}>{formatMoney(myShare(item), item.currency)}</ThemedText>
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
                        {item.splitCount > 1 ? `, ${formatMoney(item.amount, item.currency)}을 ${item.splitCount}명이 나눠 내요` : ''}
                      </ThemedText>
                      {increase && (
                        <ThemedText type="small" themeColor="due">
                          {formatDayKo(increase.paidOn)} 결제부터 {formatMoney(increase.from, increase.currency)}에서{' '}
                          {formatMoney(increase.to, increase.currency)}으로 올랐어요.
                        </ThemedText>
                      )}
                      <ThemedText type="small">
                        해지하면 1년에 {formatMoney(yearlyCost(item), item.currency)} 아껴요.
                      </ThemedText>
                      <ThemedText type="smallBold">언제 알려드릴까요?</ThemedText>
                      <Choice
                        options={NOTIFY_OPTIONS}
                        value={item.notifyDays === null ? 'off' : String(item.notifyDays)}
                        disabled={busyId !== null}
                        onChange={(v) => void changeNotify(item, v)}
                      />
                      <View style={styles.actions}>
                        <View style={styles.flex}>
                          <Button size="small" variant="secondary" title="수정" disabled={busyId !== null} onPress={() => setEditing(item)} />
                        </View>
                        <View style={styles.flex}>
                          <Button size="small" variant="secondary" title="해지했어요" disabled={busyId !== null} onPress={() => void cancel(item)} />
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}

            {cancelled.length > 0 && (
              <View style={[styles.cancelled, { borderTopColor: theme.line }]}>
                <Button
                  size="small"
                  variant="secondary"
                  title={showCancelled ? '해지한 구독 접기' : `해지한 구독 ${cancelled.length}개 보기`}
                  onPress={() => setShowCancelled(!showCancelled)}
                />
                {showCancelled &&
                  cancelled.map((row) => (
                    <View key={row.id} style={styles.row}>
                      <View style={styles.dimmed}>
                        <ServiceLogo serviceKey={row.service_key} name={row.name} size={44} />
                      </View>
                      <ThemedText style={[styles.name, styles.flex]}>{row.name}</ThemedText>
                      <Button size="small" variant="secondary" title="다시 구독" disabled={busyId !== null} onPress={() => void restore(row.id)} />
                    </View>
                  ))}
              </View>
            )}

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
      {editing && (
        <EditSubscription
          view={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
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
  logos: { flexDirection: 'row', gap: 6 },
  cancelled: { gap: 14, borderTopWidth: 1, paddingTop: 20, marginTop: Spacing.two },
  dimmed: { opacity: 0.45 },
  empty: { alignItems: 'center', gap: Spacing.one, paddingTop: Spacing.five },
  center: { textAlign: 'center' },
});

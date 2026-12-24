// 화면에 보여 줄 값을 계산하는 순수 함수. Supabase나 기기 기능을 쓰지 않아 테스트하기 쉽다.
import {
  addDays,
  addMonths,
  type BillingCycle,
  buildReport,
  dDay,
  detectRecurring,
  localToday,
  nextBillingDate,
  type Report,
  type ReportPaymentRow,
  type SubscriptionCandidate,
  type SubscriptionRow,
} from '@/lib/backend';
import type { PaymentRowT, SubscriptionRowT } from '@/lib/data';

export interface SubView {
  id: string;
  name: string;
  serviceKey: string | null;
  category: string;
  amount: number;
  currency: string;
  cycle: BillingCycle;
  cardLast4: string | null;
  notifyDays: number | null;
  nextBillingOn: string;
  dDay: number;
}

/** 사용 중인 구독을 다음 결제일이 가까운 순서로. */
export function activeSubscriptionViews(rows: SubscriptionRowT[], today = localToday()): SubView[] {
  return rows
    .filter((r) => r.status === 'active')
    .map((r) => {
      const cycle = r.billing_cycle as BillingCycle;
      return {
        id: r.id,
        name: r.name,
        serviceKey: r.service_key,
        category: r.category,
        amount: r.amount,
        currency: r.currency,
        cycle,
        cardLast4: r.card_last4,
        notifyDays: r.notify_days_before,
        nextBillingOn: nextBillingDate(r.anchor_date, cycle, today, r.started_on),
        dDay: dDay(r.anchor_date, cycle, today, r.started_on),
      };
    })
    .sort((a, b) => a.dDay - b.dDay);
}

/**
 * 구독 후보. 이미 구독 목록에 있는 가맹점(확정이든 제외든)은 빼서 다시 뜨지 않게 한다.
 */
export function pendingCandidates(payments: PaymentRowT[], subscriptions: SubscriptionRowT[]): SubscriptionCandidate[] {
  const known = new Set(subscriptions.map((s) => s.merchant_key));
  return detectRecurring(payments).filter((c) => !known.has(c.merchant_key));
}

/** 원화 구독을 한 달 기준으로 환산한 합계. 외화는 환율을 적용하지 않으므로 제외한다. */
export function monthlyKrwEstimate(views: SubView[]): { total: number; excludedCurrencies: string[] } {
  let total = 0;
  const excluded = new Set<string>();
  for (const v of views) {
    if (v.currency !== 'KRW') {
      excluded.add(v.currency);
      continue;
    }
    total += v.cycle === 'yearly' ? v.amount / 12 : v.amount;
  }
  return { total: Math.round(total), excludedCurrencies: [...excluded] };
}

/** 최근 여섯 달 리포트. 이번 달을 포함한다. */
export function recentReport(
  subscriptions: SubscriptionRowT[],
  payments: PaymentRowT[],
  today = localToday(),
): Report {
  const thisMonth = today.slice(0, 7);
  const from = addMonths(`${thisMonth}-01`, -5).slice(0, 7);
  const subs = subscriptions.map((s) => ({
    ...s,
    billing_cycle: s.billing_cycle as BillingCycle,
    status: s.status as SubscriptionRow['status'],
  }));
  const pays: ReportPaymentRow[] = payments.map((p) => ({
    subscription_id: p.subscription_id,
    amount: p.amount,
    currency: p.currency,
    paid_on: p.paid_on,
  }));
  return buildReport(subs, pays, { from, to: thisMonth }, today);
}

/** 알림을 보낼 날짜(결제 N일 전). 이미 지났으면 null. */
export function reminderDate(view: SubView, today = localToday()): string | null {
  if (view.notifyDays === null) return null;
  const on = addDays(view.nextBillingOn, -view.notifyDays);
  return on < today ? null : on;
}

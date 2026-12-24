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
  type PriceIncrease,
  priceIncrease,
  type Report,
  type ReportPaymentRow,
  type SubscriptionCandidate,
  type SubscriptionRow,
  type Totals,
} from '@/lib/backend';
import type { PaymentRowT, SubscriptionRowT } from '@/lib/data';
import type { Rates } from '@/lib/rates';

export interface SubView {
  id: string;
  serviceKey: string | null;
  name: string;
  category: string;
  amount: number;
  currency: string;
  cycle: BillingCycle;
  /** 최근 결제일과 첫 결제일. 결제 일정을 계산할 때 쓴다. */
  anchor: string;
  startedOn: string;
  cardLast4: string | null;
  /** 함께 내는 사람 수. 1이면 혼자 낸다. */
  splitCount: number;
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
        serviceKey: r.service_key,
        name: r.name,
        category: r.category,
        amount: r.amount,
        currency: r.currency,
        cycle,
        anchor: r.anchor_date,
        startedOn: r.started_on,
        cardLast4: r.card_last4,
        // 나눠 내기 열이 아직 없는 DB에서도 동작하게 한다.
        splitCount: r.split_count ?? 1,
        notifyDays: r.notify_days_before,
        nextBillingOn: nextBillingDate(r.anchor_date, cycle, today, r.started_on),
        dDay: dDay(r.anchor_date, cycle, today, r.started_on),
      };
    })
    .sort((a, b) => a.dDay - b.dDay);
}

/** dismissAs: "아니에요"를 눌렀을 때 저장할 상태. 해지한 구독을 제외로 바꾸면 지난 지출이 리포트에서 빠지므로 해지로 둔다. */
export type PendingCandidate = SubscriptionCandidate & { dismissAs: 'excluded' | 'cancelled' };

/**
 * 구독 후보. 사용 중이거나 후보에서 제외한 가맹점은 빼서 다시 뜨지 않게 한다.
 * 해지한 뒤에 다시 결제한 서비스는 쓰던 이름 그대로 후보로 올린다. 해지 전 결제는 구독에 연결돼 있어 여기 들어오지 않는다.
 */
export function pendingCandidates(payments: PaymentRowT[], subscriptions: SubscriptionRowT[]): PendingCandidate[] {
  const byMerchant = new Map(subscriptions.map((s) => [s.merchant_key, s]));
  return detectRecurring(payments).flatMap((c): PendingCandidate[] => {
    const saved = byMerchant.get(c.merchant_key);
    if (!saved) return [{ ...c, dismissAs: 'excluded' }];
    if (saved.status !== 'cancelled') return [];
    return [{ ...c, name: saved.name, category: saved.category, dismissAs: 'cancelled' }];
  });
}

/** 환율을 아는 통화는 원화로 바꿔 더하고, 모르는 통화는 그대로 남긴다. */
export function toKrw(totals: Totals, rates: Rates): Totals {
  const result: Totals = {};
  for (const [currency, amount] of Object.entries(totals)) {
    const rate = currency === 'KRW' ? 1 : rates[currency]?.krw;
    const key = rate ? 'KRW' : currency;
    result[key] = (result[key] ?? 0) + amount * (rate ?? 1);
  }
  return result;
}

/** 최근 두 달 안에 값이 오른 구독. 구독 id로 찾는다. */
export function recentIncreases(views: SubView[], payments: PaymentRowT[], today = localToday()): Record<string, PriceIncrease> {
  const since = addDays(today, -60);
  const result: Record<string, PriceIncrease> = {};
  for (const view of views) {
    const increase = priceIncrease(payments, view.id);
    if (increase && increase.paidOn >= since) result[view.id] = increase;
  }
  return result;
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

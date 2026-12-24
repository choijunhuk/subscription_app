/** 구독을 줄이는 데 도움이 되는 계산. 저장하지 않고 화면에서 매번 구한다. */
import type { BillingCycle, DateString } from './dates';
import type { ReportPaymentRow, Totals } from './report';

export interface Costed {
  amount: number;
  currency: string;
  cycle: BillingCycle;
  /** 함께 내는 사람 수. 없으면 혼자 낸다. */
  splitCount?: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** 한 번 결제할 때 내가 내는 금액. */
export function myShare(item: Costed): number {
  return round(item.amount / (item.splitCount ?? 1));
}

/** 해지하면 1년에 아끼는 금액. */
export function yearlyCost(item: Costed): number {
  return round((item.amount * (item.cycle === 'yearly' ? 1 : 12)) / (item.splitCount ?? 1));
}

/** 한 달 기준으로 나눈 통화별 합계. 연 결제는 12로 나눈다. */
export function monthlyTotals(items: Costed[]): Totals {
  const totals: Totals = {};
  for (const item of items) totals[item.currency] = (totals[item.currency] ?? 0) + yearlyCost(item) / 12;
  return Object.fromEntries(Object.entries(totals).map(([currency, amount]) => [currency, round(amount)]));
}

export interface Overlap<T> {
  category: string;
  items: T[];
  totals: Totals;
}

/** 같은 종류를 둘 이상 쓰는 경우. 'etc'는 서로 다른 서비스가 섞이므로 뺀다. */
export function findOverlaps<T extends Costed & { category: string }>(items: T[]): Overlap<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    if (item.category !== 'etc') groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  }
  return [...groups]
    .filter(([, group]) => group.length > 1)
    .map(([category, group]) => ({ category, items: group, totals: monthlyTotals(group) }));
}

export interface PriceIncrease {
  from: number;
  to: number;
  currency: string;
  paidOn: DateString;
}

/**
 * 가장 최근 결제가 바로 전 결제보다 올랐는지.
 * 해외 서비스는 원화로 결제하면 환율 때문에 금액이 조금씩 달라지므로 5% 미만은 무시한다.
 */
export function priceIncrease(payments: ReportPaymentRow[], subscriptionId: string, minRatio = 0.05): PriceIncrease | null {
  const [last, previous] = payments
    .filter((p) => p.subscription_id === subscriptionId)
    .sort((a, b) => (a.paid_on < b.paid_on ? 1 : a.paid_on > b.paid_on ? -1 : 0));
  if (!last || !previous || last.currency !== previous.currency) return null;
  if (last.amount < previous.amount * (1 + minRatio)) return null;
  return { from: previous.amount, to: last.amount, currency: last.currency, paidOn: last.paid_on };
}

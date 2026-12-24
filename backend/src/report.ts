/**
 * 지출 리포트 집계. 기기에서 계산한다.
 * 그 달에 실제 결제 기록이 있으면 그 금액을 쓰고, 없으면 구독 정보로 추정한다.
 * 사용자가 매달 문자를 붙여넣지 않아도 차트가 비지 않게 하려는 것이다.
 */
import { addDays, addMonths, type BillingCycle, billingDatesBetween, type DateString } from './dates';

/** subscriptions 테이블 행에서 집계에 쓰는 열. */
export interface SubscriptionRow {
  id: string;
  name: string;
  category: string;
  amount: number;
  currency: string;
  billing_cycle: BillingCycle;
  anchor_date: DateString;
  started_on: DateString;
  status: 'active' | 'excluded' | 'cancelled';
  /** 함께 내는 사람 수. 2 이상이면 내 몫만 센다. */
  split_count?: number;
}

export interface ReportPaymentRow {
  subscription_id: string | null;
  amount: number;
  currency: string;
  paid_on: DateString;
}

/** 통화별 합계. 환율을 적용하지 않으므로 통화끼리 더하지 않는다. */
export type Totals = Record<string, number>;

export interface ReportEntry {
  /** 'YYYY-MM' */
  month: string;
  subscription_id: string;
  name: string;
  category: string;
  currency: string;
  amount: number;
  /** true면 결제 기록 없이 구독 정보로 추정한 금액. */
  estimated: boolean;
}

export interface Report {
  entries: ReportEntry[];
  /** 범위 안의 모든 달. 지출이 없는 달도 빈 합계로 들어간다. */
  monthly: { month: string; totals: Totals; estimated: boolean }[];
  /** KRW 합계가 큰 순. */
  services: { subscription_id: string; name: string; category: string; totals: Totals }[];
  categories: { category: string; totals: Totals }[];
  totals: Totals;
}

function addTo(totals: Totals, currency: string, amount: number): void {
  totals[currency] = Math.round(((totals[currency] ?? 0) + amount) * 100) / 100;
}

function monthsInRange(from: string, to: string): string[] {
  const months: string[] = [];
  for (let date = `${from}-01`; date.slice(0, 7) <= to; date = addMonths(date, 1)) months.push(date.slice(0, 7));
  return months;
}

/**
 * @param range 'YYYY-MM' 형식의 시작 달과 끝 달 (둘 다 포함)
 * @param today 이 날짜까지의 결제만 센다. 아직 오지 않은 결제일은 넣지 않는다.
 */
export function buildReport(
  subscriptions: SubscriptionRow[],
  payments: ReportPaymentRow[],
  range: { from: string; to: string },
  today: DateString,
): Report {
  const entries: ReportEntry[] = [];
  for (const month of monthsInRange(range.from, range.to)) {
    const first = `${month}-01`;
    const last = addDays(addMonths(first, 1), -1);
    for (const sub of subscriptions) {
      if (sub.status === 'excluded') continue;
      const base = { month, subscription_id: sub.id, name: sub.name, category: sub.category };

      const share = sub.split_count ?? 1;
      const paid: Totals = {};
      for (const payment of payments) {
        if (payment.subscription_id === sub.id && payment.paid_on >= first && payment.paid_on <= last) {
          addTo(paid, payment.currency, payment.amount / share);
        }
      }
      if (Object.keys(paid).length > 0) {
        for (const [currency, amount] of Object.entries(paid)) entries.push({ ...base, currency, amount, estimated: false });
        continue;
      }
      if (sub.status !== 'active') continue; // 해지한 구독은 추정하지 않는다.
      const from = sub.started_on > first ? sub.started_on : first;
      const to = today < last ? today : last;
      const times = billingDatesBetween(sub.anchor_date, sub.billing_cycle, from, to, sub.started_on).length;
      if (times > 0) entries.push({ ...base, currency: sub.currency, amount: (sub.amount * times) / share, estimated: true });
    }
  }

  const totals: Totals = {};
  const monthly = monthsInRange(range.from, range.to).map((month) => ({ month, totals: {} as Totals, estimated: false }));
  const services = new Map<string, Report['services'][number]>();
  const categories = new Map<string, Report['categories'][number]>();
  for (const entry of entries) {
    const bucket = monthly.find((m) => m.month === entry.month)!;
    addTo(bucket.totals, entry.currency, entry.amount);
    bucket.estimated = bucket.estimated || entry.estimated;

    if (!services.has(entry.subscription_id)) {
      services.set(entry.subscription_id, { subscription_id: entry.subscription_id, name: entry.name, category: entry.category, totals: {} });
    }
    addTo(services.get(entry.subscription_id)!.totals, entry.currency, entry.amount);

    if (!categories.has(entry.category)) categories.set(entry.category, { category: entry.category, totals: {} });
    addTo(categories.get(entry.category)!.totals, entry.currency, entry.amount);

    addTo(totals, entry.currency, entry.amount);
  }
  const byKrw = (a: { totals: Totals }, b: { totals: Totals }) => (b.totals.KRW ?? 0) - (a.totals.KRW ?? 0);
  return {
    entries,
    monthly,
    services: [...services.values()].sort(byKrw),
    categories: [...categories.values()].sort(byKrw),
    totals,
  };
}

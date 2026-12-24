/**
 * 반복 결제 판단. 아직 구독에 묶이지 않은 결제를 가맹점별로 모아
 * 간격과 금액이 일정하면 구독 후보로 내놓는다. 후보는 저장하지 않고 매번 계산한다.
 */
import { type BillingCycle, type DateString, daysBetween } from './dates';
import { getService } from './services';

/** payments 테이블 행에서 판단에 쓰는 열. */
export interface PaymentRow {
  id: string;
  subscription_id: string | null;
  merchant_key: string;
  merchant: string;
  amount: number;
  currency: string;
  paid_on: DateString;
}

/** 실제 데이터로 시험하며 조정하는 기준값. */
export interface RecurrenceOptions {
  /** 월 결제로 볼 간격 오차(일). 주말·말일 때문에 결제일이 며칠 밀린다. */
  dayTolerance: number;
  /** 연 결제로 볼 간격 오차(일). */
  yearTolerance: number;
  /** 사용자가 문자를 빠뜨린 달을 몇 달까지 건너뛰어 인정할지. */
  maxGapMonths: number;
  /** 금액 차이 허용 비율. 환율 변동과 소폭 인상을 받아 준다. */
  amountTolerance: number;
  /** 후보가 되려면 필요한 최소 결제 횟수. */
  minCount: number;
}

export const DEFAULT_RECURRENCE_OPTIONS: RecurrenceOptions = {
  dayTolerance: 4,
  yearTolerance: 7,
  maxGapMonths: 3,
  amountTolerance: 0.15,
  minCount: 2,
};

export interface SubscriptionCandidate {
  merchant_key: string;
  service_key: string | null;
  name: string;
  category: string;
  /** 가장 최근 결제 금액. */
  amount: number;
  currency: string;
  billing_cycle: BillingCycle;
  /** 가장 최근 결제일. */
  anchor_date: DateString;
  /** 가장 이른 결제일. */
  started_on: DateString;
  count: number;
  /** high: 3회 이상 빠짐없이 반복했거나 사전에 있는 서비스. medium: 그 외. */
  confidence: 'high' | 'medium';
  payment_ids: string[];
}

const AVERAGE_MONTH = 30.44;

/** 간격이 몇 개월짜리인지. 월 단위가 아니면 0. */
function monthsApart(days: number, options: RecurrenceOptions): number {
  const months = Math.round(days / AVERAGE_MONTH);
  const fits = months >= 1 && months <= options.maxGapMonths && Math.abs(days - months * AVERAGE_MONTH) <= options.dayTolerance;
  return fits ? months : 0;
}

export function detectRecurring(
  payments: PaymentRow[],
  overrides: Partial<RecurrenceOptions> = {},
): SubscriptionCandidate[] {
  const options = { ...DEFAULT_RECURRENCE_OPTIONS, ...overrides };
  const groups = new Map<string, PaymentRow[]>();
  for (const payment of payments) {
    if (payment.subscription_id) continue;
    const key = `${payment.merchant_key}|${payment.currency}`;
    groups.set(key, [...(groups.get(key) ?? []), payment]);
  }

  const candidates: SubscriptionCandidate[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => (a.paid_on < b.paid_on ? -1 : a.paid_on > b.paid_on ? 1 : 0));
    if (sorted.length < options.minCount) continue;

    const gaps = sorted.slice(1).map((payment, i) => daysBetween(sorted[i].paid_on, payment.paid_on));
    const months = gaps.map((days) => monthsApart(days, options));
    // 간격이 전부 2~3개월이면 분기 결제일 수 있다. 월 결제로 잘못 확정하면 리포트가 부풀므로 후보에서 뺀다.
    const monthly = months.every((m) => m > 0) && months.includes(1);
    const yearly = gaps.every((days) => Math.abs(days - 365) <= options.yearTolerance);
    if (!monthly && !yearly) continue;

    const amounts = sorted.map((payment) => payment.amount);
    const highest = Math.max(...amounts);
    if ((highest - Math.min(...amounts)) / highest > options.amountTolerance) continue;

    const latest = sorted[sorted.length - 1];
    const service = getService(latest.merchant_key);
    const unbroken = monthly ? months.every((m) => m === 1) : true;
    candidates.push({
      merchant_key: latest.merchant_key,
      service_key: service ? service.key : null,
      name: service ? service.name : latest.merchant,
      category: service ? service.category : 'etc',
      amount: latest.amount,
      currency: latest.currency,
      billing_cycle: monthly ? 'monthly' : 'yearly',
      anchor_date: latest.paid_on,
      started_on: sorted[0].paid_on,
      count: sorted.length,
      confidence: service || (sorted.length >= 3 && unbroken) ? 'high' : 'medium',
      payment_ids: sorted.map((payment) => payment.id),
    });
  }
  return candidates.sort((a, b) => (a.anchor_date < b.anchor_date ? 1 : a.anchor_date > b.anchor_date ? -1 : 0));
}

/** supabase.rpc('save_subscription', ...)에 그대로 넘길 인자. 확정은 'active', 제외는 'excluded'. */
export function toSaveSubscriptionArgs(candidate: SubscriptionCandidate, status: 'active' | 'excluded' | 'cancelled') {
  return {
    p_merchant_key: candidate.merchant_key,
    p_name: candidate.name,
    p_amount: candidate.amount,
    p_anchor_date: candidate.anchor_date,
    p_currency: candidate.currency,
    p_billing_cycle: candidate.billing_cycle,
    p_category: candidate.category,
    p_service_key: candidate.service_key,
    p_status: status,
  };
}

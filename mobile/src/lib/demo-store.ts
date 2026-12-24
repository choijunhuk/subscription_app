// 데모 모드용 메모리 저장소. Supabase의 register_payment, save_subscription과 같은 규칙으로 동작한다.
import type { SubscriptionPatch } from '@/lib/data';
import {
  addDays,
  addMonths,
  localToday,
  type Database,
  type ParsedPayment,
  type SubscriptionCandidate,
} from '@/lib/backend';

type SubRow = Database['public']['Tables']['subscriptions']['Row'];
type PayRow = Database['public']['Tables']['payments']['Row'];
type RegisterResult = { paymentId: string; subscriptionId: string | null; duplicate: boolean };

const USER = 'demo-user';
const now = () => new Date().toISOString();

interface SampleSpec {
  id: string;
  name: string;
  category: string;
  amount: number;
  currency: string;
  /** 지난달까지의 금액. 가격 인상을 보여 주는 예시에만 쓴다. */
  amountBefore?: number;
  /** 다음 결제까지 남은 일수 */
  nextIn: number;
  /** 몇 달 전부터 구독했는지 */
  startedBack: number;
  cardLast4: string | null;
  notifyDays: number | null;
  merchantKey: string;
  serviceKey: string | null;
  merchant: string;
}

const SAMPLE: SampleSpec[] = [
  { id: 'netflix', name: '넷플릭스', category: 'ott', amount: 17000, amountBefore: 13500, currency: 'KRW', nextIn: 3, startedBack: 8, cardLast4: '1234', notifyDays: 1, merchantKey: 'netflix', serviceKey: 'netflix', merchant: 'NETFLIX.COM' },
  { id: 'spotify', name: 'Spotify Premium', category: 'music', amount: 10900, currency: 'KRW', nextIn: 12, startedBack: 6, cardLast4: '1234', notifyDays: 3, merchantKey: 'spotify', serviceKey: null, merchant: 'SPOTIFY' },
  { id: 'claude', name: 'Claude Pro', category: 'ai', amount: 27, currency: 'USD', nextIn: 20, startedBack: 5, cardLast4: '5678', notifyDays: 1, merchantKey: 'claude.ai', serviceKey: null, merchant: 'CLAUDE.AI' },
  { id: 'icloud', name: 'iCloud+ 50GB', category: 'cloud', amount: 1100, currency: 'KRW', nextIn: 6, startedBack: 4, cardLast4: null, notifyDays: null, merchantKey: 'apple:1100', serviceKey: null, merchant: 'APPLE.COM/BILL' },
  { id: 'youtube', name: 'YouTube Premium', category: 'ott', amount: 14900, currency: 'KRW', nextIn: 27, startedBack: 3, cardLast4: '5678', notifyDays: 1, merchantKey: 'youtube premium', serviceKey: 'youtube_premium', merchant: 'GOOGLE YOUTUBE' },
];

function seed(): { subs: SubRow[]; pays: PayRow[] } {
  const today = localToday();
  const subs: SubRow[] = [];
  const pays: PayRow[] = [];

  for (const s of SAMPLE) {
    const anchor = addMonths(addDays(today, s.nextIn), -1);
    const started = addMonths(anchor, -s.startedBack);
    subs.push({
      id: `sub-${s.id}`,
      user_id: USER,
      merchant_key: s.merchantKey,
      service_key: s.serviceKey,
      name: s.name,
      category: s.category,
      amount: s.amount,
      currency: s.currency,
      billing_cycle: 'monthly',
      anchor_date: anchor,
      started_on: started,
      card_last4: s.cardLast4,
      status: 'active',
      notify_days_before: s.notifyDays,
      split_count: 1,
      created_at: now(),
    });
    for (let k = 0; k <= s.startedBack; k++) {
      const paidOn = addMonths(anchor, -k);
      if (paidOn < started || paidOn > today) continue;
      pays.push({
        id: `pay-${s.id}-${k}`,
        user_id: USER,
        subscription_id: `sub-${s.id}`,
        merchant_key: s.merchantKey,
        merchant: s.merchant,
        amount: k > 0 ? (s.amountBefore ?? s.amount) : s.amount,
        currency: s.currency,
        paid_on: paidOn,
        card_last4: s.cardLast4,
        source: 'paste',
        created_at: now(),
      });
    }
  }

  // 아직 구독으로 묶이지 않은 반복 결제 (후보 화면에서 확인할 수 있다)
  const gym = addMonths(addDays(today, -5), 0);
  for (let k = 0; k < 3; k++) {
    pays.push({
      id: `pay-gym-${k}`,
      user_id: USER,
      subscription_id: null,
      merchant_key: 'fitness park',
      merchant: 'FITNESS PARK',
      amount: 59000,
      currency: 'KRW',
      paid_on: addMonths(gym, -k),
      card_last4: '9999',
      source: 'paste',
      created_at: now(),
    });
  }

  return { subs, pays };
}

let state = seed();
let seq = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now()}-${++seq}`;

type Billing = Pick<SubRow, 'amount' | 'currency' | 'anchor_date' | 'started_on'>;

/** DB 함수와 같은 규칙: 금액은 더 최근 결제일 때만 바꾸고, 기간은 넓히기만 한다. */
function latest(saved: SubRow, next: Billing): Billing {
  const newer = next.anchor_date >= saved.anchor_date ? next : saved;
  return {
    amount: newer.amount,
    currency: newer.currency,
    anchor_date: newer.anchor_date,
    started_on: next.started_on < saved.started_on ? next.started_on : saved.started_on,
  };
}

export const demoStore = {
  async subscriptions(): Promise<SubRow[]> {
    return state.subs.map((s) => ({ ...s }));
  },

  async payments(): Promise<PayRow[]> {
    return state.pays.map((p) => ({ ...p }));
  },

  async updateSubscription(id: string, patch: SubscriptionPatch) {
    state.subs = state.subs.map((s) => (s.id === id ? { ...s, ...patch } : s));
  },

  async register(payment: ParsedPayment, subscribe: boolean, source: 'paste' | 'manual' | 'share'): Promise<RegisterResult> {
    const dup = state.pays.find(
      (p) =>
        p.merchant_key === payment.merchantKey &&
        p.amount === payment.amount &&
        p.currency === payment.currency &&
        p.paid_on === payment.paidOn,
    );
    if (dup) return { paymentId: dup.id, subscriptionId: dup.subscription_id, duplicate: true };

    let subId: string | null = null;
    const active = state.subs.find(
      (s) => s.merchant_key === payment.merchantKey && s.status === 'active' && s.currency === payment.currency,
    );
    const inactive = state.subs.find((s) => s.merchant_key === payment.merchantKey && s.status !== 'active');
    if (active) {
      subId = active.id;
      state.subs = state.subs.map((s) =>
        s.id === active.id
          ? { ...s, ...latest(s, { ...payment, anchor_date: payment.paidOn, started_on: payment.paidOn }) }
          : s,
      );
    } else if (subscribe && inactive) {
      // 해지하거나 제외했던 서비스를 다시 등록하면 이름과 설정은 두고 되살린다.
      subId = inactive.id;
      state.subs = state.subs.map((s) =>
        s.id === inactive.id
          ? { ...s, status: 'active', ...latest(s, { ...payment, anchor_date: payment.paidOn, started_on: payment.paidOn }) }
          : s,
      );
    } else if (subscribe && !state.subs.some((s) => s.merchant_key === payment.merchantKey)) {
      subId = nextId('sub');
      state.subs = [
        ...state.subs,
        {
          id: subId,
          user_id: USER,
          merchant_key: payment.merchantKey,
          service_key: payment.serviceKey,
          name: payment.name,
          category: payment.category,
          amount: payment.amount,
          currency: payment.currency,
          billing_cycle: payment.cycle,
          anchor_date: payment.paidOn,
          started_on: payment.paidOn,
          card_last4: payment.cardLast4,
          status: 'active',
          notify_days_before: 1,
          split_count: 1,
          created_at: now(),
        },
      ];
    }

    const paymentId = nextId('pay');
    state.pays = [
      ...state.pays,
      {
        id: paymentId,
        user_id: USER,
        subscription_id: subId,
        merchant_key: payment.merchantKey,
        merchant: payment.merchant,
        amount: payment.amount,
        currency: payment.currency,
        paid_on: payment.paidOn,
        card_last4: payment.cardLast4,
        source,
        created_at: now(),
      },
    ];
    return { paymentId, subscriptionId: subId, duplicate: false };
  },

  async saveCandidate(candidate: SubscriptionCandidate, status: 'active' | 'excluded', name?: string) {
    const existing = state.subs.find((s) => s.merchant_key === candidate.merchant_key);
    const fields = {
      name: name ?? candidate.name,
      category: candidate.category,
      amount: candidate.amount,
      currency: candidate.currency,
      billing_cycle: candidate.billing_cycle,
      anchor_date: candidate.anchor_date,
      started_on: candidate.started_on,
      service_key: candidate.service_key,
      status,
    };
    let subId: string;
    if (existing) {
      subId = existing.id;
      state.subs = state.subs.map((s) => (s.id === existing.id ? { ...s, ...fields, ...latest(s, candidate) } : s));
    } else {
      subId = nextId('sub');
      state.subs = [
        ...state.subs,
        { id: subId, user_id: USER, merchant_key: candidate.merchant_key, card_last4: null, notify_days_before: 1, split_count: 1, created_at: now(), ...fields },
      ];
    }
    if (status === 'active') {
      state.pays = state.pays.map((p) =>
        candidate.payment_ids.includes(p.id) && p.subscription_id === null && p.currency === candidate.currency
          ? { ...p, subscription_id: subId }
          : p,
      );
    }
  },

  async linkPayments(subscriptionId: string, paymentIds: string[]) {
    state.pays = state.pays.map((p) =>
      paymentIds.includes(p.id) && p.subscription_id === null ? { ...p, subscription_id: subscriptionId } : p,
    );
  },

  async signOut() {
    // 데모 모드는 로그인이 없다. 샘플 데이터를 처음 상태로 되돌린다.
    state = seed();
  },
};

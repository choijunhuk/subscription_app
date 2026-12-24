// 화면에서 쓰는 데이터 함수. Supabase 호출과 데모 저장소 분기는 여기에만 둔다.
import { FunctionsHttpError } from '@supabase/supabase-js';

import {
  type Database,
  type ParsedPayment,
  type SubscriptionCandidate,
  toRegisterPaymentArgs,
  toSaveSubscriptionArgs,
} from '@/lib/backend';
import { isDemoMode } from '@/lib/config';
import { demoAuth } from '@/lib/demo-auth';
import { demoAdvice } from '@/lib/demo-advice';
import { demoStore } from '@/lib/demo-store';
import { activeSubscriptionViews } from '@/lib/insights';
import { getSupabase } from '@/lib/supabase';

export type SubscriptionRowT = Database['public']['Tables']['subscriptions']['Row'];
export type PaymentRowT = Database['public']['Tables']['payments']['Row'];

export async function fetchSubscriptions(): Promise<SubscriptionRowT[]> {
  if (isDemoMode) return demoStore.subscriptions();
  const { data, error } = await getSupabase().from('subscriptions').select('*');
  if (error) throw error;
  return data ?? [];
}

export async function fetchPayments(): Promise<PaymentRowT[]> {
  if (isDemoMode) return demoStore.payments();
  const { data, error } = await getSupabase().from('payments').select('*').order('paid_on', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** 사용자가 고칠 수 있는 구독 값. */
export type SubscriptionPatch = Pick<
  Database['public']['Tables']['subscriptions']['Update'],
  'name' | 'amount' | 'category' | 'billing_cycle' | 'anchor_date' | 'started_on' | 'notify_days_before' | 'split_count'
> & { status?: 'active' | 'cancelled' };

/** 알림 기간 변경, 내용 수정, 해지와 되돌리기. */
export async function updateSubscription(id: string, patch: SubscriptionPatch): Promise<void> {
  if (isDemoMode) return demoStore.updateSubscription(id, patch);
  const { error } = await getSupabase().from('subscriptions').update(patch).eq('id', id);
  if (error) throw error;
}

/** 구독 후보 확정('active') 또는 제외('excluded'). name을 주면 그 이름으로 저장한다. */
export async function saveCandidate(
  candidate: SubscriptionCandidate,
  status: 'active' | 'excluded',
  name?: string,
): Promise<void> {
  if (isDemoMode) return demoStore.saveCandidate(candidate, status, name);
  const args = toSaveSubscriptionArgs({ ...candidate, name: name ?? candidate.name }, status);
  const { error } = await getSupabase().rpc('save_subscription', {
    ...args,
    p_service_key: args.p_service_key ?? undefined,
  });
  if (error) throw error;
}

/**
 * 결제를 구독에 연결만 한다. 구독의 상태, 금액, 통화는 그대로 둔다.
 * 해지한 구독을 다시 결제했지만 구독은 아니라고 답했을 때, 쓴 돈이 리포트에 남게 하려고 쓴다.
 */
export async function linkPayments(subscriptionId: string, paymentIds: string[]): Promise<void> {
  if (isDemoMode) return demoStore.linkPayments(subscriptionId, paymentIds);
  const { error } = await getSupabase()
    .from('payments')
    .update({ subscription_id: subscriptionId })
    .in('id', paymentIds)
    .is('subscription_id', null);
  if (error) throw error;
}

export interface RegisterResult {
  paymentId: string;
  subscriptionId: string | null;
  duplicate: boolean;
}

/** 확인된 결제를 저장한다. 같은 결제가 이미 있으면 duplicate가 true로 온다. */
export async function registerPayment(
  payment: ParsedPayment,
  options: { subscribe: boolean; source: 'paste' | 'manual' | 'share' },
): Promise<RegisterResult> {
  if (isDemoMode) {
    return demoStore.register(payment, options.subscribe, options.source);
  }
  const args = toRegisterPaymentArgs(payment, options);
  const { data, error } = await getSupabase().rpc('register_payment', {
    ...args,
    // 타입 정의는 null을 허용하지 않으므로 빈 값은 생략한다.
    p_card_last4: args.p_card_last4 ?? undefined,
    p_service_key: args.p_service_key ?? undefined,
  });
  if (error) throw error;

  const r = data as unknown as { payment_id: string; subscription_id: string | null; duplicate: boolean };
  return { paymentId: r.payment_id, subscriptionId: r.subscription_id, duplicate: r.duplicate };
}

export interface Advice {
  summary: string;
  suggestions: { title: string; detail: string }[];
}

const ADVICE_ERROR: Record<string, string> = {
  limit: '하루에 다섯 번까지 물어볼 수 있어요. 내일 다시 물어봐 주세요.',
  empty: '구독을 하나 이상 추가한 뒤에 물어봐 주세요.',
  busy: '지금 요청이 많아요. 잠시 뒤에 다시 시도해 주세요.',
  signed_out: '로그인이 필요합니다. 다시 로그인해 주세요.',
};

/** 절약 방법을 AI에게 묻는다. 서버 함수가 로그인한 사용자의 구독을 직접 읽는다. */
export async function fetchAdvice(): Promise<Advice> {
  if (isDemoMode) return demoAdvice(activeSubscriptionViews(await demoStore.subscriptions()));
  const { data, error } = await getSupabase().functions.invoke<Advice>('analyze-subscriptions', { method: 'POST' });
  if (error instanceof FunctionsHttpError) {
    const { code } = await error.context.json().catch(() => ({}));
    throw new Error(ADVICE_ERROR[code] ?? '지금은 AI 분석을 쓸 수 없어요. 나중에 다시 시도해 주세요.');
  }
  if (error || !data) throw new Error('AI 답을 받지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
  return data;
}

export async function signOutUser(): Promise<void> {
  if (isDemoMode) {
    demoAuth.signOut();
    return demoStore.signOut();
  }
  // 이 기기에서만 로그아웃한다. 오프라인이어도 기기에 저장된 로그인 정보는 지워진다.
  const { error } = await getSupabase().auth.signOut({ scope: 'local' });
  if (error) throw error;
}

// 결제 확인·수정 화면의 입력값(문자열)을 백엔드가 쓰는 ParsedPayment로 바꾸고 검증한다.
import {
  type BillingCycle,
  type Category,
  localToday,
  makeDate,
  merchantKeyOf,
  type ParsedPayment,
  type ParseWarning,
} from '@/lib/backend';

export interface Draft {
  name: string;
  merchant: string;
  merchantKey: string;
  serviceKey: string | null;
  category: Category;
  cycle: BillingCycle;
  amount: string;
  currency: string;
  paidOn: string;
  cardLast4: string;
  /** 구독으로 등록할지. 사전에 있는 서비스는 켜고, 그 외는 끈 상태가 기본이다. */
  subscribe: boolean;
}

export function draftFromParsed(payment: ParsedPayment): Draft {
  return {
    name: payment.name,
    merchant: payment.merchant,
    merchantKey: payment.merchantKey,
    serviceKey: payment.serviceKey,
    category: payment.category,
    cycle: payment.cycle,
    amount: String(payment.amount),
    currency: payment.currency,
    paidOn: payment.paidOn,
    cardLast4: payment.cardLast4 ?? '',
    subscribe: payment.serviceKey !== null,
  };
}

/** 분석에 실패했을 때: 찾은 값만 채우고 나머지는 빈칸으로 둔다. */
export function draftFromPartial(partial: Partial<ParsedPayment>): Draft {
  return {
    name: partial.name ?? '',
    merchant: partial.merchant ?? '',
    merchantKey: partial.merchantKey ?? '',
    serviceKey: partial.serviceKey ?? null,
    category: partial.category ?? 'etc',
    cycle: partial.cycle ?? 'monthly',
    amount: partial.amount !== undefined ? String(partial.amount) : '',
    currency: partial.currency ?? 'KRW',
    paidOn: partial.paidOn ?? localToday(),
    cardLast4: partial.cardLast4 ?? '',
    subscribe: false,
  };
}

export type BuildResult = { ok: true; payment: ParsedPayment } | { ok: false; error: string };

/** 서비스명과 금액 검사. 추가 화면과 수정 화면이 함께 쓴다. */
export function checkNameAndAmount(
  nameText: string,
  amountText: string,
): { ok: true; name: string; amount: number } | { ok: false; error: string } {
  const name = nameText.trim();
  if (!name) return { ok: false, error: '서비스명을 입력해 주세요.' };
  if (name.length > 80) return { ok: false, error: '서비스명은 80자 이하로 입력해 주세요.' };
  if (/\d{8,}/.test(name)) return { ok: false, error: '서비스명에 긴 숫자를 넣을 수 없습니다.' };

  const amount = Number(amountText.replace(/,/g, '').trim());
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: '금액은 0보다 큰 숫자로 입력해 주세요.' };
  }
  return { ok: true, name, amount };
}

export const DATE_ERROR = '결제일은 YYYY-MM-DD 형식으로 입력해 주세요.';

/** 웹에서는 날짜를 글자로 적으므로 실제로 있는 날짜인지 확인한다. */
export function isValidDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return m !== null && makeDate(Number(m[1]), Number(m[2]), Number(m[3])) === text;
}

export function buildPayment(draft: Draft): BuildResult {
  const basics = checkNameAndAmount(draft.name, draft.amount);
  if (!basics.ok) return basics;
  const { name, amount } = basics;

  const currency = draft.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { ok: false, error: '통화는 세 글자 코드로 입력해 주세요. (예: KRW, USD)' };
  }

  const paidOn = draft.paidOn.trim();
  if (!isValidDate(paidOn)) return { ok: false, error: DATE_ERROR };

  const card = draft.cardLast4.trim();
  if (card !== '' && !/^\d{4}$/.test(card)) {
    return { ok: false, error: '카드 끝 4자리는 숫자 4개로 입력하거나 비워 주세요.' };
  }

  // 수동 입력이면 가맹점 키를 서비스명 기준으로 만든다 (backend/README.md의 frontend-contract 참고).
  const merchantKey = draft.merchantKey || merchantKeyOf(null, name, amount);

  return {
    ok: true,
    payment: {
      name,
      merchant: draft.merchant.trim() || name,
      merchantKey,
      serviceKey: draft.serviceKey,
      category: draft.category,
      cycle: draft.cycle,
      amount,
      currency,
      paidOn,
      cardLast4: card === '' ? null : card,
    },
  };
}

export const FAIL_REASON_TEXT: Record<string, string> = {
  empty: '붙여넣은 내용이 없습니다.',
  no_amount: '금액을 찾지 못했습니다. 아래에서 직접 입력해 주세요.',
  no_date: '결제일을 찾지 못했습니다. 아래에서 직접 입력해 주세요.',
  no_merchant: '서비스명을 찾지 못했습니다. 아래에서 직접 입력해 주세요.',
};

export const WARNING_TEXT: Record<ParseWarning, string> = {
  unknown_merchant: '사전에 없는 서비스입니다. 서비스명을 확인해 주세요.',
  aggregator: 'Apple·Google 대행 결제입니다. 실제 서비스명(예: iCloud+)을 입력해 주세요.',
  multiple_amounts: '금액이 여러 개 보여서 하나를 골랐습니다. 금액을 확인해 주세요.',
  multiple_dates: '날짜가 여러 개 보여서 하나를 골랐습니다. 결제일을 확인해 주세요.',
};


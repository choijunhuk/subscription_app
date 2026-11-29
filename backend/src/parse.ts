/**
 * 결제 문자·영수증 글에서 금액, 통화, 날짜, 서비스명, 카드 끝 4자리를 뽑는다.
 * 기기 안에서만 돌고 외부로 아무것도 보내지 않는다. 원문은 어디에도 저장하지 않는다.
 */
import { addDays, type BillingCycle, type DateString, localToday, makeDate } from './dates';
import { maskSensitive } from './mask';
import { type Category, findService, normalizeMerchant, type ServiceDef } from './services';

export interface ParsedPayment {
  /** 화면에 보여 줄 가맹점명. */
  merchant: string;
  /** 같은 구독의 결제를 묶는 키. 사용자가 이름을 고쳐도 바뀌지 않는다. */
  merchantKey: string;
  /** 사전에 있는 서비스면 그 키, 아니면 null. */
  serviceKey: string | null;
  name: string;
  category: Category;
  amount: number;
  /** ISO 4217 세 글자 (KRW, USD ...). */
  currency: string;
  paidOn: DateString;
  cardLast4: string | null;
  cycle: BillingCycle;
}

export type ParseWarning =
  /** 사전에 없는 가맹점. 가맹점명을 추정했으니 사용자가 확인해야 한다. */
  | 'unknown_merchant'
  /** Apple·Google Play 대행 결제. 실제 서비스명을 사용자가 적어야 한다. */
  | 'aggregator'
  /** 금액이 여러 개라 첫 번째를 골랐다. */
  | 'multiple_amounts'
  /** 날짜가 여러 개라 첫 번째를 골랐다. */
  | 'multiple_dates';

export type ParseFailReason = 'empty' | 'cancelled' | 'no_amount' | 'no_date' | 'no_merchant';

export type ParseResult =
  | { ok: true; payment: ParsedPayment; confidence: 'high' | 'low'; warnings: ParseWarning[]; maskedText: string }
  /** 실패하면 저장하지 않고, 찾은 값(partial)만 채워서 수동 입력 화면으로 넘긴다. */
  | { ok: false; reason: ParseFailReason; partial: Partial<ParsedPayment>; maskedText: string };

// 숫자로 끝나게 잡아서 문장 부호(쉼표·마침표)가 금액에 붙지 않게 한다.
const NUM = String.raw`\d[\d,.]*\d|\d`;
const SYMBOL_FIRST = new RegExp(String.raw`(US\$|USD|\$|EUR|€|JPY|¥|GBP|£|KRW|₩|￦)\s?(${NUM})`, 'gi');
const NUMBER_FIRST = new RegExp(String.raw`(${NUM})\s?(USD|EUR|JPY|GBP|KRW|달러|유로|엔|파운드|원)(?![a-z화])`, 'gi');

const CURRENCY: Record<string, string> = {
  'us$': 'USD', usd: 'USD', $: 'USD', 달러: 'USD',
  eur: 'EUR', '€': 'EUR', 유로: 'EUR',
  jpy: 'JPY', '¥': 'JPY', 엔: 'JPY',
  gbp: 'GBP', '£': 'GBP', 파운드: 'GBP',
  krw: 'KRW', '₩': 'KRW', '￦': 'KRW', 원: 'KRW',
};

// 결제 금액이 아닌 숫자 앞에 붙는 말.
// '누적결제금액', '월누적 승인금액'처럼 낱말이 더 붙어도 걸러야 하므로 뒤에 글자 몇 개를 허용한다.
const NOT_PAYMENT = /(누적|잔액|한도|포인트|적립|할인|잔여|부가세|세금|vat|tax|subtotal|소계)[^\n\d]{0,8}$/i;
// 'Amount'나 '승인금액'만으로는 최종 금액인지 알 수 없어서 넣지 않는다 (세금 전 금액, 원화 환산액일 수 있다).
const TOTAL_LABEL = /(합계|총\s?액|결제\s?금액|청구\s?금액|total(\s?amount)?|amount\s?(paid|charged|due))\s*[:：]?\s*$/i;
const MAX_AMOUNT = 100_000_000;

interface AmountHit {
  at: number;
  amount: number;
  currency: string;
  labeled: boolean;
}

function findAmount(text: string): { amount: number; currency: string; ambiguous: boolean } | null {
  const hits = new Map<number, AmountHit>();
  const add = (labelEnd: number, numberAt: number, digits: string, unit: string) => {
    // '9,99', '1.234,56'처럼 쉼표 뒤가 두 자리면 유럽식 소수점이고, '17.000'은 점이 천 단위 구분이다.
    const european = /^\d{1,3}(\.\d{3})*,\d{2}$/.test(digits);
    const dotThousands = /^\d{1,3}(\.\d{3})+$/.test(digits);
    const amount = Number(
      european ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(dotThousands ? /[.,]/g : /,/g, ''),
    );
    if (!(amount > 0) || amount > MAX_AMOUNT || hits.has(numberAt)) return;
    const before = text.slice(Math.max(0, labelEnd - 14), labelEnd);
    if (NOT_PAYMENT.test(before)) return;
    hits.set(numberAt, { at: numberAt, amount, currency: CURRENCY[unit.toLowerCase()], labeled: TOTAL_LABEL.test(before) });
  };
  for (const m of text.matchAll(SYMBOL_FIRST)) add(m.index, m.index + m[0].length - m[2].length, m[2], m[1]);
  for (const m of text.matchAll(NUMBER_FIRST)) add(m.index, m.index, m[1], m[2]);

  const ordered = [...hits.values()].sort((a, b) => a.at - b.at);
  if (ordered.length === 0) return null;
  const labeled = ordered.find((hit) => hit.labeled);
  const chosen = labeled ?? ordered[0];
  const distinct = new Set(ordered.map((hit) => `${hit.amount}${hit.currency}`)).size;
  return { amount: chosen.amount, currency: chosen.currency, ambiguous: !labeled && distinct > 1 };
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_ALT = MONTH_NAMES.join('|');
const DATE_YMD = /(20\d{2})\s?[.\-/년]\s?(\d{1,2})\s?[.\-/월]\s?(\d{1,2})/g;
const DATE_MDY_EN = new RegExp(String.raw`(${MONTH_ALT})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})`, 'gi');
const DATE_DMY_EN = new RegExp(String.raw`(\d{1,2})\s+(${MONTH_ALT})[a-z]*\.?,?\s+(20\d{2})`, 'gi');
const DATE_MD_KO = /(\d{1,2})월\s?(\d{1,2})일/g;
const DATE_MD_SLASH = /(^|[^\d/.])(\d{1,2})\/(\d{1,2})(?![\d/])/g;
// 결제일이 아닌 날짜(다음 결제일, 만료일) 앞에 붙는 말.
const NOT_PAID_DATE = /다음|갱신|만료|가입|시작|기간|~|next|renew|expire|until|period|start|since/i;
const PAID_DATE_LABEL = /(결제\s?일시?|승인\s?일시?|거래\s?일시?|date paid|paid on|paid)\s*[:：]?\s*$/i;

function monthNumber(name: string): number {
  return MONTH_NAMES.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

function findDate(text: string, today: DateString): { date: DateString; ambiguous: boolean } | null {
  const limit = addDays(today, 1); // 시간대 차이로 하루 앞선 날짜까지는 받는다.
  const hits: { at: number; date: DateString; labeled: boolean }[] = [];
  let rest = text;

  const collect = (pattern: RegExp, read: (m: RegExpMatchArray) => { at: number; date: DateString | null }) => {
    for (const m of rest.matchAll(pattern)) {
      const { at, date } = read(m);
      const before = text.slice(Math.max(0, at - 14), at);
      if (date && date <= limit && !NOT_PAID_DATE.test(before)) hits.push({ at, date, labeled: PAID_DATE_LABEL.test(before) });
    }
    // 연도가 있는 날짜를 연도 없는 패턴이 다시 읽지 않게 지운다.
    rest = rest.replace(pattern, (whole) => ' '.repeat(whole.length));
  };
  const thisYear = Number(today.slice(0, 4));
  const withoutYear = (month: number, day: number): DateString | null => {
    const date = makeDate(thisYear, month, day);
    return date && date > limit ? makeDate(thisYear - 1, month, day) : date;
  };

  collect(DATE_YMD, (m) => ({ at: m.index!, date: makeDate(+m[1], +m[2], +m[3]) }));
  collect(DATE_MDY_EN, (m) => ({ at: m.index!, date: makeDate(+m[3], monthNumber(m[1]), +m[2]) }));
  collect(DATE_DMY_EN, (m) => ({ at: m.index!, date: makeDate(+m[3], monthNumber(m[2]), +m[1]) }));
  collect(DATE_MD_KO, (m) => ({ at: m.index!, date: withoutYear(+m[1], +m[2]) }));
  collect(DATE_MD_SLASH, (m) => ({ at: m.index! + m[1].length, date: withoutYear(+m[2], +m[3]) }));

  hits.sort((a, b) => a.at - b.at);
  if (hits.length === 0) return null;
  const labeled = hits.find((hit) => hit.labeled);
  const distinct = new Set(hits.map((hit) => hit.date)).size;
  return { date: (labeled ?? hits[0]).date, ambiguous: !labeled && distinct > 1 };
}

const ISSUER =
  '(?:KB국민|국민|신한|삼성|현대|롯데|하나|우리|NH농협|농협|BC|비씨|씨티|카카오뱅크|토스뱅크|케이뱅크|IBK기업|기업|SC제일|수협|우체국|새마을금고|신협)';
const ISSUER_WITH_WORD = new RegExp(String.raw`${ISSUER}\s?(?:체크카드|신용카드|카드|체크|은행|뱅크)`, 'g');
const ISSUER_WITH_DIGITS = new RegExp(String.raw`${ISSUER}(?=\s?\(?\d{4})`, 'g');
const STOP_WORDS = new Set(['결제', '사용', '이용', '출금', '체크', '신용', '해외', '국내', '님', '카드', '체크카드', '원', '완료', '안내', '금액']);
const EDGE_PUNCT = /^[^0-9a-zA-Z가-힣]+|[^0-9a-zA-Z가-힣]+$/g;

/** 사전에 없는 가맹점명 추정. 알려진 요소를 다 지우고 남은 마지막 덩어리를 가맹점명으로 본다. */
function guessMerchant(masked: string): string | null {
  if (masked.length > 200) return null; // 긴 영수증은 추정이 맞지 않는다. 수동 입력으로 넘긴다.
  let last = '';
  for (const rawLine of masked.split('\n')) {
    const line = rawLine
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(SYMBOL_FIRST, ' ')
      .replace(NUMBER_FIRST, ' ')
      .replace(DATE_YMD, ' ')
      .replace(DATE_MD_KO, ' ')
      .replace(DATE_MD_SLASH, '$1 ')
      .replace(/\d{1,2}:\d{2}(?::\d{2})?/g, ' ')
      .replace(/\(\d{4}\)/g, ' ')
      .replace(/\d{4}(?=\s?(?:해외\s?)?승인)/g, ' ')
      .replace(ISSUER_WITH_WORD, ' ')
      .replace(ISSUER_WITH_DIGITS, ' ')
      .replace(/해외\s?승인|승인|일시불|할부|\d+개월|누적|잔액/g, ' ');

    let chunk: string[] = [];
    const flush = () => {
      if (chunk.length > 0) last = chunk.join(' ');
      chunk = [];
    };
    for (const rawToken of line.split(/\s+/)) {
      const token = rawToken.replace(EDGE_PUNCT, '');
      const keep =
        token.length >= 2 &&
        /[a-zA-Z가-힣]/.test(token) &&
        !/\d{4,}/.test(token) && // 승인번호·영수증 번호가 가맹점명에 섞이지 않게 한다.
        !STOP_WORDS.has(token) &&
        !/^[가-힣]\*+[가-힣]*$/.test(token);
      if (keep) chunk.push(token);
      else flush();
    }
    flush();
  }
  return last ? last.slice(0, 40) : null;
}

// 돈이 실제로 나가지 않은 문자: 취소, 거절, 실패, 환불, 결제 예정 안내.
const NOT_CHARGED =
  /취소|거절|실패|한도\s?초과|환불|결제\s?예정\s?안내|결제될 예정|declined|failed|refund|revers|will be charged|upcoming (payment|charge)/i;
const YEARLY = /연간|연\s?결제|annual|yearly|(?:1년|12개월)\s?(?:구독|이용권|플랜)/i;

export function merchantKeyOf(service: ServiceDef | null, merchant: string, amount: number): string {
  if (!service) return normalizeMerchant(merchant);
  // 대행 결제는 가맹점명이 같으므로 금액으로 구독을 구분한다.
  return service.aggregator ? `${service.key}:${amount}` : service.key;
}

export function parsePayment(text: string, today: DateString = localToday()): ParseResult {
  const { masked, cardLast4 } = maskSensitive(text.replace(/\r\n?/g, '\n').trim());
  const fail = (reason: ParseFailReason, partial: Partial<ParsedPayment> = {}): ParseResult => ({
    ok: false,
    reason,
    partial,
    maskedText: masked,
  });
  if (!masked) return fail('empty');
  if (NOT_CHARGED.test(masked)) return fail('cancelled');

  const service = findService(masked);
  const money = findAmount(masked);
  const when = findDate(masked, today);
  const paidOn = when ? when.date : null;
  const merchant = service ? service.name : guessMerchant(masked);

  const partial: Partial<ParsedPayment> = {
    cardLast4,
    cycle: YEARLY.test(masked) ? 'yearly' : 'monthly',
    serviceKey: service && !service.aggregator ? service.key : null,
    category: service ? service.category : 'etc',
    ...(money && { amount: money.amount, currency: money.currency }),
    ...(paidOn && { paidOn }),
    ...(merchant && { merchant, name: merchant }),
  };
  if (!money) return fail('no_amount', partial);
  if (!paidOn) return fail('no_date', partial);
  if (!merchant || !normalizeMerchant(merchant)) return fail('no_merchant', partial);

  const warnings: ParseWarning[] = [];
  if (!service) warnings.push('unknown_merchant');
  if (service?.aggregator) warnings.push('aggregator');
  if (money.ambiguous) warnings.push('multiple_amounts');
  if (when?.ambiguous) warnings.push('multiple_dates');

  return {
    ok: true,
    payment: { ...(partial as ParsedPayment), merchantKey: merchantKeyOf(service, merchant, money.amount) },
    confidence: warnings.length === 0 ? 'high' : 'low',
    warnings,
    maskedText: masked,
  };
}

/** supabase.rpc('register_payment', ...)에 그대로 넘길 인자를 만든다. */
export function toRegisterPaymentArgs(
  payment: ParsedPayment,
  options: { subscribe: boolean; source?: 'paste' | 'manual' | 'share' },
) {
  return {
    p_merchant_key: payment.merchantKey,
    p_merchant: payment.merchant,
    p_amount: payment.amount,
    p_paid_on: payment.paidOn,
    p_currency: payment.currency,
    p_card_last4: payment.cardLast4,
    p_source: options.source ?? 'paste',
    p_subscribe: options.subscribe,
    p_name: payment.name,
    p_billing_cycle: payment.cycle,
    p_category: payment.category,
    p_service_key: payment.serviceKey,
  };
}

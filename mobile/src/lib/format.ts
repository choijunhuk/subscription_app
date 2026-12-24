import type { Category, Totals } from '@/lib/backend';

export const CATEGORY_LABEL: Record<Category, string> = {
  ott: 'OTT',
  music: '음악',
  ai: 'AI',
  cloud: '클라우드',
  productivity: '생산성',
  shopping: '쇼핑',
  reading: '독서',
  education: '교육',
  game: '게임',
  etc: '기타',
};

export const CYCLE_LABEL = { monthly: '매월', yearly: '매년' } as const;

export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABEL) as Category[]).map((value) => ({
  value,
  label: CATEGORY_LABEL[value],
}));

export const CYCLE_OPTIONS = (Object.keys(CYCLE_LABEL) as (keyof typeof CYCLE_LABEL)[]).map((value) => ({
  value,
  label: CYCLE_LABEL[value],
}));

/** 1234567 → "1,234,567" (Hermes의 Intl 지원 차이를 피하려고 직접 묶는다) */
function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatMoney(amount: number, currency: string): string {
  if (currency === 'KRW') {
    return `${groupThousands(String(Math.round(amount)))}원`;
  }
  const fixed = (Math.round(amount * 100) / 100).toString();
  const [intPart, decPart] = fixed.split('.');
  const body = decPart ? `${groupThousands(intPart)}.${decPart}` : groupThousands(intPart);
  if (currency === 'USD') return `$${body}`;
  return `${body} ${currency}`;
}

/** 통화별 합계를 한 줄로. 통화끼리 더하지 않는다. */
export function formatTotals(totals: Totals): string {
  const parts = Object.entries(totals).map(([currency, amount]) => formatMoney(amount, currency));
  return parts.length === 0 ? '없음' : parts.join(' + ');
}

/** 'YYYY-MM-DD' → '2026년 12월 3일' */
export function formatDateKo(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  return `${y}년 ${m}월 ${d}일`;
}

/** 'YYYY-MM-DD' → '12월 3일' */
export function formatDayKo(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** 결제일까지 남은 일수를 말로. */
export function formatDaysLeft(days: number): string {
  if (days === 0) return '오늘';
  if (days === 1) return '내일';
  return `${days}일 뒤`;
}

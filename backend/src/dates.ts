/** 날짜는 전부 'YYYY-MM-DD' 문자열로 다룬다. 시간대 오차를 피하려고 계산은 UTC로만 한다. */
export type DateString = string;
export type BillingCycle = 'monthly' | 'yearly';

const DAY_MS = 86_400_000;

function parts(date: DateString): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 실제로 있는 날짜면 문자열을, 아니면 null을 돌려준다 (예: 2월 30일은 null). */
export function makeDate(year: number, month: number, day: number): DateString | null {
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(year, month)) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** 기기 현지 시각 기준 오늘. */
export function localToday(now: Date = new Date()): DateString {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** to - from (일). */
export function daysBetween(from: DateString, to: DateString): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}

export function addDays(date: DateString, days: number): DateString {
  const [y, m, d] = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** n개월 뒤(음수면 앞). 그 달에 같은 날이 없으면 말일로 맞춘다 (1/31 + 1개월 = 2/28). */
export function addMonths(date: DateString, months: number): DateString {
  const [y, m, d] = parts(date);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
}

function monthIndex(date: DateString): number {
  const [y, m] = parts(date);
  return y * 12 + (m - 1);
}

/**
 * 매달 31일에 결제하는 구독은 2월에 28일로 당겨지고, 그 날짜가 최근 결제일(anchor)로 저장된다.
 * 그대로 계산하면 3월 결제일이 28일로 나오므로, 기준일이 말일이고 첫 결제일의 날짜가 더 크면
 * 첫 결제일을 기준으로 삼는다.
 */
function billingBase(anchor: DateString, cycle: BillingCycle, startedOn?: DateString): DateString {
  if (!startedOn) return anchor;
  const [ay, am, ad] = parts(anchor);
  const [, sm, sd] = parts(startedOn);
  const monthEnd = ad === daysInMonth(ay, am);
  const samePhase = cycle === 'monthly' || am === sm;
  return monthEnd && samePhase && sd > ad ? startedOn : anchor;
}

/**
 * 오늘 또는 그 이후의 첫 결제일. 기준일(최근 결제일)이 오늘이면 이미 결제한 것이므로 다음 회차를 준다.
 * startedOn(첫 결제일)을 넘기면 말일 결제 구독의 날짜를 바로잡는다.
 * 항상 기준일(anchor)에서 직접 계산한다. 직전 결제일에 한 달씩 더하면
 * 1/31 → 2/28 → 3/28 처럼 날짜가 밀리기 때문이다.
 */
export function nextBillingDate(
  anchor: DateString,
  cycle: BillingCycle,
  today: DateString,
  startedOn?: DateString,
): DateString {
  if (anchor > today) return anchor;
  const paid = anchor;
  anchor = billingBase(anchor, cycle, startedOn);
  const step = cycle === 'yearly' ? 12 : 1;
  const k = Math.floor((monthIndex(today) - monthIndex(anchor)) / step);
  const candidate = addMonths(anchor, k * step);
  return candidate >= today && candidate > paid ? candidate : addMonths(anchor, (k + 1) * step);
}

/** 결제일까지 남은 일수. 오늘이 결제일이면 0. */
export function dDay(anchor: DateString, cycle: BillingCycle, today: DateString, startedOn?: DateString): number {
  return daysBetween(today, nextBillingDate(anchor, cycle, today, startedOn));
}

/** from 이상 to 이하에 들어오는 결제일 목록 (기준일 이전도 포함). */
export function billingDatesBetween(
  anchor: DateString,
  cycle: BillingCycle,
  from: DateString,
  to: DateString,
  startedOn?: DateString,
): DateString[] {
  if (from > to) return [];
  anchor = billingBase(anchor, cycle, startedOn);
  const step = cycle === 'yearly' ? 12 : 1;
  const result: DateString[] = [];
  let k = Math.floor((monthIndex(from) - monthIndex(anchor)) / step) - 1;
  for (;;) {
    const date = addMonths(anchor, k * step);
    if (date > to) break;
    if (date >= from) result.push(date);
    k += 1;
  }
  return result;
}

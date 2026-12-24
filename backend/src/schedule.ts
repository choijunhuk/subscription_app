import { addDays, billingDatesBetween, type BillingCycle, type DateString } from './dates';

/** 결제 일정을 계산하는 데 필요한 값. */
export interface Billable {
  anchor: DateString;
  cycle: BillingCycle;
  startedOn: DateString;
}

export interface CalendarDay<T> {
  date: DateString;
  items: T[];
}

/** 이번 주 일요일부터 weeks주 동안의 달력. 날마다 그날 결제되는 구독이 들어 있다. */
export function paymentCalendar<T extends Billable>(items: T[], today: DateString, weeks = 5): CalendarDay<T>[][] {
  const start = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  const end = addDays(start, weeks * 7 - 1);
  const byDate = new Map<DateString, T[]>();
  for (const item of items) {
    for (const date of billingDatesBetween(item.anchor, item.cycle, start, end, item.startedOn)) {
      // 첫 결제일보다 앞선 날짜는 실제 결제가 아니다.
      if (date < item.startedOn) continue;
      byDate.set(date, [...(byDate.get(date) ?? []), item]);
    }
  }
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      return { date, items: byDate.get(date) ?? [] };
    }),
  );
}

export interface Reminder<T> {
  item: T;
  /** 알림을 보낼 날짜. */
  remindOn: DateString;
  billingOn: DateString;
}

/**
 * 앞으로 예약할 결제 알림을 가까운 순서로 돌려준다.
 * 앱을 한동안 열지 않아도 알림이 이어지도록 구독마다 여러 회차를 만든다.
 * iOS는 앱마다 예약 알림을 64개까지만 보관하므로 limit으로 자른다.
 * skipToday는 오늘의 알림 시각이 이미 지났을 때 쓴다.
 */
export function upcomingReminders<T extends Billable & { notifyDays: number | null }>(
  items: T[],
  today: DateString,
  { perItem = 3, limit = 60, skipToday = false }: { perItem?: number; limit?: number; skipToday?: boolean } = {},
): Reminder<T>[] {
  return items
    .flatMap((item) => {
      const days = item.notifyDays;
      if (days === null) return [];
      // 연 결제도 perItem회차가 들어오도록 넉넉히 찾는다.
      const until = addDays(today, 366 * (perItem + 1));
      return billingDatesBetween(item.anchor, item.cycle, today, until, item.startedOn)
        .map((billingOn) => ({ item, billingOn, remindOn: addDays(billingOn, -days) }))
        // 최근 결제일이 오늘이면 그 회차는 이미 결제했다.
        .filter((r) => r.billingOn >= item.startedOn && (r.billingOn > item.anchor || item.anchor > today))
        .filter((r) => (skipToday ? r.remindOn > today : r.remindOn >= today))
        .slice(0, perItem);
    })
    .sort((a, b) => (a.remindOn < b.remindOn ? -1 : a.remindOn > b.remindOn ? 1 : 0))
    .slice(0, limit);
}

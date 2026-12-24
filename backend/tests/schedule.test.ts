import { type BillingCycle, paymentCalendar, upcomingReminders } from '../src';

const sub = (id: string, anchor: string, extra: { cycle?: BillingCycle; startedOn?: string; notifyDays?: number | null } = {}) => ({
  id,
  anchor,
  cycle: extra.cycle ?? ('monthly' as const),
  startedOn: extra.startedOn ?? anchor,
  notifyDays: extra.notifyDays === undefined ? 1 : extra.notifyDays,
});

describe('paymentCalendar', () => {
  // 2026-12-24는 목요일이다.
  it('이번 주 일요일부터 5주를 만들고 결제일에 구독을 넣는다', () => {
    const weeks = paymentCalendar([sub('netflix', '2026-11-27'), sub('claude', '2026-12-13')], '2026-12-24');
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0].date).toBe('2026-12-20');
    expect(weeks[4][6].date).toBe('2027-01-23');
    const paid = weeks.flat().filter((d) => d.items.length > 0);
    expect(paid.map((d) => [d.date, d.items[0].id])).toEqual([
      ['2026-12-27', 'netflix'],
      ['2027-01-13', 'claude'],
    ]);
  });

  it('같은 날 결제는 함께 담고, 첫 결제일 이전은 비워 둔다', () => {
    const weeks = paymentCalendar([sub('a', '2026-12-25'), sub('b', '2026-11-25')], '2026-12-24');
    expect(weeks[0][5].items.map((i) => i.id)).toEqual(['a', 'b']);
    const future = paymentCalendar([sub('c', '2027-01-20')], '2026-12-24').flat();
    expect(future.filter((d) => d.items.length > 0).map((d) => d.date)).toEqual(['2027-01-20']);
  });
});

describe('upcomingReminders', () => {
  it('구독마다 여러 회차를 가까운 순서로 만든다', () => {
    const list = upcomingReminders([sub('a', '2026-12-05', { notifyDays: 3 }), sub('b', '2026-12-10')], '2026-12-24', { perItem: 2 });
    expect(list.map((r) => [r.item.id, r.remindOn, r.billingOn])).toEqual([
      ['a', '2027-01-02', '2027-01-05'],
      ['b', '2027-01-09', '2027-01-10'],
      ['a', '2027-02-02', '2027-02-05'],
      ['b', '2027-02-09', '2027-02-10'],
    ]);
  });

  it('알림을 끈 구독과 이미 지난 알림은 빼고, 당일 알림은 넣는다', () => {
    const list = upcomingReminders(
      [sub('off', '2026-12-25', { notifyDays: null }), sub('late', '2026-12-25', { notifyDays: 7 }), sub('today', '2026-12-24', { notifyDays: 0 })],
      '2026-12-24',
      { perItem: 1 },
    );
    expect(list.map((r) => [r.item.id, r.remindOn])).toEqual([
      ['today', '2026-12-24'],
      ['late', '2027-01-18'],
    ]);
  });

  it('연 결제도 다음 회차를 찾고, 전체 개수를 제한한다', () => {
    const yearly = upcomingReminders([sub('y', '2026-03-01', { cycle: 'yearly' })], '2026-12-24');
    expect(yearly.map((r) => r.billingOn)).toEqual(['2027-03-01', '2028-03-01', '2029-03-01']);
    // 이번 회차의 알림 날짜가 이미 지났어도 다음 해 알림은 남는다.
    const late = upcomingReminders([sub('l', '2025-12-28', { cycle: 'yearly', notifyDays: 7 })], '2026-12-24', { perItem: 1 });
    expect(late.map((r) => r.billingOn)).toEqual(['2027-12-28']);
    const many = Array.from({ length: 40 }, (_, i) => sub(`s${i}`, '2026-12-10'));
    expect(upcomingReminders(many, '2026-12-24')).toHaveLength(60);
  });
});

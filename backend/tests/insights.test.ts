import { type BillingCycle, buildReport, findOverlaps, monthlyTotals, myShare, nextBillingDate, priceIncrease, upcomingReminders, yearlyCost } from '../src';

const item = (amount: number, extra: { currency?: string; cycle?: BillingCycle; splitCount?: number; category?: string } = {}) => ({
  amount,
  currency: 'KRW',
  cycle: 'monthly' as BillingCycle,
  category: 'ott',
  ...extra,
});

describe('금액 계산', () => {
  it('연 결제와 나눠 내기를 반영해 통화별로 더한다', () => {
    expect(yearlyCost(item(17000))).toBe(204000);
    expect(yearlyCost(item(120000, { cycle: 'yearly', splitCount: 4 }))).toBe(30000);
    expect(myShare(item(17000, { splitCount: 2 }))).toBe(8500);
    expect(monthlyTotals([item(17000, { splitCount: 2 }), item(120000, { cycle: 'yearly' }), item(27, { currency: 'USD' })])).toEqual({
      KRW: 18500,
      USD: 27,
    });
    // 나누어떨어지지 않아도 1년 금액이 틀어지지 않는다.
    expect(yearlyCost(item(10000, { splitCount: 3 }))).toBe(40000);
  });

  it('리포트는 내 몫만 센다', () => {
    const sub = {
      id: 's', name: '넷플릭스', category: 'ott', amount: 17000, currency: 'KRW', billing_cycle: 'monthly' as const,
      anchor_date: '2026-11-27', started_on: '2026-10-27', status: 'active' as const, split_count: 2,
    };
    const paid = [{ subscription_id: 's', amount: 17000, currency: 'KRW', paid_on: '2026-11-27' }];
    // 10월은 추정, 11월은 실제 기록이다.
    expect(buildReport([sub], paid, { from: '2026-10', to: '2026-11' }, '2026-11-30').totals).toEqual({ KRW: 17000 });
  });
});

describe('findOverlaps', () => {
  it('같은 종류가 둘 이상일 때만 알리고 기타는 뺀다', () => {
    const list = findOverlaps([item(17000), item(14900), item(10900, { category: 'music' }), item(1, { category: 'etc' }), item(2, { category: 'etc' })]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ category: 'ott', totals: { KRW: 31900 } });
  });
});

describe('priceIncrease', () => {
  const pay = (paid_on: string, amount: number, currency = 'KRW') => ({ subscription_id: 's', amount, currency, paid_on });

  it('최근 결제가 올랐으면 알려준다', () => {
    const rows = [pay('2026-11-27', 17000), pay('2026-10-27', 13500), pay('2026-09-27', 13500)];
    expect(priceIncrease(rows, 's')).toEqual({ from: 13500, to: 17000, currency: 'KRW', paidOn: '2026-11-27' });
  });

  it('환율 수준의 변동, 인하, 다른 통화, 첫 결제는 무시한다', () => {
    expect(priceIncrease([pay('2026-11-01', 36500), pay('2026-10-01', 35900)], 's')).toBeNull();
    expect(priceIncrease([pay('2026-11-01', 9900), pay('2026-10-01', 13500)], 's')).toBeNull();
    expect(priceIncrease([pay('2026-11-01', 27000), pay('2026-10-01', 20, 'USD')], 's')).toBeNull();
    expect(priceIncrease([pay('2026-11-01', 17000)], 's')).toBeNull();
  });
});

describe('오늘 결제한 구독', () => {
  it('다음 결제일은 다음 회차다', () => {
    expect(nextBillingDate('2026-12-24', 'monthly', '2026-12-24')).toBe('2027-01-24');
    expect(nextBillingDate('2026-12-24', 'yearly', '2026-12-24')).toBe('2027-12-24');
    expect(nextBillingDate('2026-02-28', 'monthly', '2026-02-28', '2026-01-31')).toBe('2026-03-31');
  });

  it('이미 결제한 회차는 알리지 않고, 앞으로 올 첫 결제는 알린다', () => {
    const sub = (anchor: string) => ({ anchor, startedOn: anchor, cycle: 'monthly' as const, notifyDays: 0 });
    const first = (anchor: string, skipToday = false) => upcomingReminders([sub(anchor)], '2026-12-24', { perItem: 1, skipToday })[0].billingOn;
    expect(first('2026-12-24')).toBe('2027-01-24');
    expect(first('2026-12-25', true)).toBe('2026-12-25');
    expect(first('2026-11-24')).toBe('2026-12-24');
    expect(first('2026-11-24', true)).toBe('2027-01-24');
  });
});

import {
  addMonths,
  billingDatesBetween,
  buildReport,
  daysBetween,
  dDay,
  makeDate,
  nextBillingDate,
  type ReportPaymentRow,
  type SubscriptionRow,
} from '../src';

describe('날짜 계산', () => {
  it('없는 날짜는 만들지 않는다', () => {
    expect(makeDate(2026, 2, 30)).toBeNull();
    expect(makeDate(2026, 13, 1)).toBeNull();
    expect(makeDate(2028, 2, 29)).toBe('2028-02-29');
  });

  it('그 달에 같은 날이 없으면 말일로 맞춘다', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('다음 결제일은 기준일에서 직접 계산해서 날짜가 밀리지 않는다', () => {
    expect(nextBillingDate('2026-01-31', 'monthly', '2026-02-01')).toBe('2026-02-28');
    expect(nextBillingDate('2026-01-31', 'monthly', '2026-03-01')).toBe('2026-03-31');
    expect(nextBillingDate('2026-10-25', 'monthly', '2026-11-29')).toBe('2026-12-25');
    expect(nextBillingDate('2026-11-25', 'monthly', '2026-12-30')).toBe('2027-01-25');
  });

  it('오늘이 결제일이면 오늘이고 D-day는 0이다', () => {
    expect(nextBillingDate('2026-10-29', 'monthly', '2026-11-29')).toBe('2026-11-29');
    expect(dDay('2026-10-29', 'monthly', '2026-11-29')).toBe(0);
    expect(dDay('2026-10-25', 'monthly', '2026-11-29')).toBe(26);
  });

  it('연 결제와 아직 오지 않은 기준일도 다룬다', () => {
    expect(nextBillingDate('2025-11-02', 'yearly', '2026-11-29')).toBe('2027-11-02');
    expect(nextBillingDate('2024-02-29', 'yearly', '2026-01-01')).toBe('2026-02-28');
    expect(nextBillingDate('2026-12-05', 'monthly', '2026-11-29')).toBe('2026-12-05');
  });

  it('기간 안의 결제일을 기준일 이전까지 포함해 돌려준다', () => {
    expect(billingDatesBetween('2026-11-25', 'monthly', '2026-09-01', '2026-11-30')).toEqual([
      '2026-09-25',
      '2026-10-25',
      '2026-11-25',
    ]);
    expect(billingDatesBetween('2026-11-25', 'yearly', '2026-01-01', '2026-10-31')).toEqual([]);
    expect(daysBetween('2026-01-31', '2026-02-28')).toBe(28);
  });
});

describe('buildReport', () => {
  const TODAY = '2026-11-29';
  const sub = (id: string, extra: Partial<SubscriptionRow>): SubscriptionRow => ({
    id,
    name: id,
    category: 'etc',
    amount: 10000,
    currency: 'KRW',
    billing_cycle: 'monthly',
    anchor_date: '2026-11-25',
    started_on: '2026-09-25',
    status: 'active',
    ...extra,
  });
  const netflix = sub('netflix', { name: '넷플릭스', category: 'ott', amount: 17000 });
  const payments: ReportPaymentRow[] = [
    { subscription_id: 'netflix', amount: 13500, currency: 'KRW', paid_on: '2026-09-25' },
    { subscription_id: 'netflix', amount: 17000, currency: 'KRW', paid_on: '2026-11-25' },
    { subscription_id: null, amount: 99000, currency: 'KRW', paid_on: '2026-11-01' },
  ];

  it('결제 기록이 있는 달은 그 금액을, 없는 달은 구독 금액으로 추정한다', () => {
    const report = buildReport([netflix], payments, { from: '2026-08', to: '2026-12' }, TODAY);
    expect(report.monthly).toEqual([
      { month: '2026-08', totals: {}, estimated: false },
      { month: '2026-09', totals: { KRW: 13500 }, estimated: false },
      { month: '2026-10', totals: { KRW: 17000 }, estimated: true },
      { month: '2026-11', totals: { KRW: 17000 }, estimated: false },
      { month: '2026-12', totals: {}, estimated: false },
    ]);
    expect(report.totals).toEqual({ KRW: 47500 });
  });

  it('통화별로 따로 합산하고 서비스·카테고리별 합계를 낸다', () => {
    const claude = sub('claude', { name: 'Claude', category: 'ai', amount: 20, currency: 'USD', anchor_date: '2026-11-24', started_on: '2026-10-24' });
    const tving = sub('tving', { name: '티빙', category: 'ott', amount: 7900, anchor_date: '2026-11-22', started_on: '2026-11-22' });
    const report = buildReport([claude, netflix, tving], payments, { from: '2026-10', to: '2026-11' }, TODAY);
    expect(report.totals).toEqual({ KRW: 41900, USD: 40 });
    expect(report.services.map((s) => [s.name, s.totals])).toEqual([
      ['넷플릭스', { KRW: 34000 }],
      ['티빙', { KRW: 7900 }],
      ['Claude', { USD: 40 }],
    ]);
    expect(report.categories).toEqual([
      { category: 'ott', totals: { KRW: 41900 } },
      { category: 'ai', totals: { USD: 40 } },
    ]);
  });

  it('아직 오지 않은 결제일은 넣지 않는다', () => {
    const report = buildReport([sub('late', { anchor_date: '2026-10-30', started_on: '2026-10-30' })], [], { from: '2026-11', to: '2026-11' }, TODAY);
    expect(report.totals).toEqual({});
  });

  it('연 구독은 결제한 달에만 잡힌다', () => {
    const yearly = sub('domain', { billing_cycle: 'yearly', amount: 22000, anchor_date: '2026-03-10', started_on: '2025-03-10' });
    const report = buildReport([yearly], [], { from: '2026-01', to: '2026-11' }, TODAY);
    expect(report.entries).toEqual([
      { month: '2026-03', subscription_id: 'domain', name: 'domain', category: 'etc', currency: 'KRW', amount: 22000, estimated: true },
    ]);
  });

  it('해지한 구독은 실제 결제만 세고, 제외한 가맹점은 세지 않는다', () => {
    const cancelled = sub('old', { status: 'cancelled' });
    const excluded = sub('store', { status: 'excluded' });
    const rows: ReportPaymentRow[] = [
      { subscription_id: 'old', amount: 10000, currency: 'KRW', paid_on: '2026-09-25' },
      { subscription_id: 'store', amount: 4500, currency: 'KRW', paid_on: '2026-10-01' },
    ];
    const report = buildReport([cancelled, excluded], rows, { from: '2026-09', to: '2026-11' }, TODAY);
    expect(report.totals).toEqual({ KRW: 10000 });
  });
});

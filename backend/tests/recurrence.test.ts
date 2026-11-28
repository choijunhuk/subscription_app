import { detectRecurring, type PaymentRow, toSaveSubscriptionArgs } from '../src';

let nextId = 0;
function pay(merchant: string, amount: number, paid_on: string, extra: Partial<PaymentRow> = {}): PaymentRow {
  nextId += 1;
  return { id: `p${nextId}`, subscription_id: null, merchant_key: merchant, merchant, amount, currency: 'KRW', paid_on, ...extra };
}

describe('detectRecurring', () => {
  it('매달 같은 금액이 3회 이상이면 확신도 높은 월 구독 후보다', () => {
    const [candidate] = detectRecurring([
      pay('동네헬스장', 55000, '2026-09-10'),
      pay('동네헬스장', 55000, '2026-10-10'),
      pay('동네헬스장', 55000, '2026-11-11'),
    ]);
    expect(candidate).toMatchObject({
      merchant_key: '동네헬스장',
      billing_cycle: 'monthly',
      amount: 55000,
      anchor_date: '2026-11-11',
      started_on: '2026-09-10',
      count: 3,
      confidence: 'high',
    });
    expect(candidate.payment_ids).toHaveLength(3);
  });

  it('2회뿐이면 후보로 올리되 확신도는 보통이다', () => {
    const [candidate] = detectRecurring([pay('요가원', 80000, '2026-10-05'), pay('요가원', 80000, '2026-11-05')]);
    expect(candidate.confidence).toBe('medium');
  });

  it('사전에 있는 서비스는 2회만으로도 확신도가 높다', () => {
    const [candidate] = detectRecurring([pay('netflix', 17000, '2026-10-25'), pay('netflix', 17000, '2026-11-25')]);
    expect(candidate).toMatchObject({ confidence: 'high', name: '넷플릭스', category: 'ott', service_key: 'netflix' });
  });

  it('한 달을 빠뜨리고 붙여넣어도 월 구독으로 본다', () => {
    const [candidate] = detectRecurring([
      pay('동네헬스장', 55000, '2026-08-10'),
      pay('동네헬스장', 55000, '2026-10-10'),
      pay('동네헬스장', 55000, '2026-11-10'),
    ]);
    expect(candidate).toMatchObject({ billing_cycle: 'monthly', confidence: 'medium' });
  });

  it('말일 결제(1/31 → 2/28 → 3/31)도 월 구독으로 본다', () => {
    const [candidate] = detectRecurring([
      pay('신문구독', 20000, '2026-01-31'),
      pay('신문구독', 20000, '2026-02-28'),
      pay('신문구독', 20000, '2026-03-31'),
    ]);
    expect(candidate).toMatchObject({ billing_cycle: 'monthly', confidence: 'high' });
  });

  it('환율 때문에 금액이 조금씩 달라도 받아 준다', () => {
    const [candidate] = detectRecurring([
      pay('해외서비스', 28100, '2026-09-03'),
      pay('해외서비스', 28950, '2026-10-03'),
      pay('해외서비스', 27800, '2026-11-03'),
    ]);
    expect(candidate).toMatchObject({ amount: 27800, billing_cycle: 'monthly' });
  });

  it('1년 간격이면 연 구독이다', () => {
    const [candidate] = detectRecurring([pay('도메인', 22000, '2025-11-02'), pay('도메인', 22000, '2026-11-03')]);
    expect(candidate).toMatchObject({ billing_cycle: 'yearly' });
  });

  it('편의점처럼 간격과 금액이 들쭉날쭉하면 후보가 아니다', () => {
    const result = detectRecurring([
      pay('편의점', 3200, '2026-11-01'),
      pay('편의점', 5400, '2026-11-04'),
      pay('편의점', 1800, '2026-11-12'),
      pay('편의점', 4100, '2026-11-13'),
    ]);
    expect(result).toEqual([]);
  });

  it('간격은 맞아도 금액 차이가 크면 후보가 아니다', () => {
    expect(detectRecurring([pay('마트', 30000, '2026-10-10'), pay('마트', 82000, '2026-11-10')])).toEqual([]);
  });

  it('1회뿐이거나 이미 구독에 묶인 결제는 보지 않는다', () => {
    const result = detectRecurring([
      pay('한번만', 9900, '2026-11-01'),
      pay('netflix', 17000, '2026-10-25', { subscription_id: 's1' }),
      pay('netflix', 17000, '2026-11-25', { subscription_id: 's1' }),
    ]);
    expect(result).toEqual([]);
  });

  it('기준값을 바꿔 시험할 수 있다', () => {
    const payments = [pay('마트', 30000, '2026-10-10'), pay('마트', 82000, '2026-11-10')];
    expect(detectRecurring(payments, { amountTolerance: 0.7 })).toHaveLength(1);
  });

  it('후보를 save_subscription 인자로 바꾼다', () => {
    const [candidate] = detectRecurring([pay('요가원', 80000, '2026-10-05'), pay('요가원', 80000, '2026-11-05')]);
    expect(toSaveSubscriptionArgs(candidate, 'excluded')).toEqual({
      p_merchant_key: '요가원',
      p_name: '요가원',
      p_amount: 80000,
      p_anchor_date: '2026-11-05',
      p_currency: 'KRW',
      p_billing_cycle: 'monthly',
      p_category: 'etc',
      p_service_key: null,
      p_status: 'excluded',
    });
  });
});

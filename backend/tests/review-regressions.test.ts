// 1차 리뷰(2026-11-29)에서 재현된 입력. 조용히 틀린 값을 내던 경우를 막는다.
import { buildReport, dDay, detectRecurring, maskSensitive, nextBillingDate, parsePayment, type PaymentRow } from '../src';

const TODAY = '2026-11-29';

describe('돈이 나가지 않은 문자는 등록하지 않는다', () => {
  it.each([
    '[Web발신]\n신한카드(1234)취소 홍*동 17,000원(일시불)11/25 13:05 넷플릭스',
    'KB국민카드1234 취소\n17,000원 11/25 13:05 넷플릭스',
    '신한카드 승인거절 17,000원 11/25 13:05 넷플릭스 한도초과',
    '넷플릭스 결제 실패 안내\n결제 금액: ₩13,500\n결제 시도일: 2026년 11월 25일',
    'Your payment of $20.00 to Anthropic was declined.\nDate Nov 25, 2026',
    '넷플릭스 결제 예정 안내 17,000원 2026-11-30',
  ])('%s', (text) => {
    expect(parsePayment(text, TODAY)).toMatchObject({ ok: false, reason: 'cancelled' });
  });
});

describe('금액과 날짜를 엉뚱한 값으로 고르지 않는다', () => {
  it.each([
    '신한카드(1234)승인 홍*동 11/25 13:05 넷플릭스 17,000원 이번달 누적결제금액 120,000원',
    '삼성1234승인 최*혁\n17,000원 일시불\n11/25 13:05 넷플릭스\n월누적 승인금액 240,000원',
  ])('누적 금액: %s', (text) => {
    expect(parsePayment(text, TODAY)).toMatchObject({ ok: true, payment: { amount: 17000 } });
  });

  it('가입일이 아니라 결제일을 고른다', () => {
    const result = parsePayment('Notion 결제 영수증\n가입일 2025-03-01\n결제일 2026-11-02\n합계 $96.00', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { paidOn: '2026-11-02' } });
  });

  it('이용기간이 아니라 결제일을 고른다', () => {
    const result = parsePayment(
      '넷플릭스 결제 영수증\n이용기간 2026.10.25 ~ 2026.11.24\n결제일 2026.11.25\n결제금액 ₩13,500',
      TODAY,
    );
    expect(result).toMatchObject({ ok: true, payment: { paidOn: '2026-11-25', amount: 13500 } });
  });

  it('표시 없는 날짜가 여러 개면 경고한다', () => {
    const result = parsePayment('넷플릭스 17,000원 2026.11.20 2026.11.25', TODAY);
    expect(result).toMatchObject({ ok: true, confidence: 'low', warnings: ['multiple_dates'] });
  });
});

describe('승인번호와 카드 끝자리', () => {
  it.each([
    '신한카드(1234)승인 12,000원 11/25 13:05 동네빵집 승인No:12345678',
    '신한카드(1234)승인 12,000원 11/25 13:05 동네빵집 승인번호 1234 5678',
    '신한카드(1234)승인 12,000원 11/25 13:05 동네빵집 Approval ID 87654321',
  ])('승인번호가 결과에 남지 않는다: %s', (text) => {
    const result = parsePayment(text, TODAY);
    expect(result).toMatchObject({ ok: true, payment: { merchant: '동네빵집', merchantKey: '동네빵집', cardLast4: '1234' } });
    expect(JSON.stringify(result)).not.toMatch(/5678|8765/);
  });

  it('괄호 안 연도를 카드 끝자리로 읽지 않는다', () => {
    const result = parsePayment('Receipt (2026)\nNetflix\nTotal $9.99\nPaid Nov 25, 2026\nVisa - 4242', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { cardLast4: '4242', paidOn: '2026-11-25' } });
  });

  it('날짜가 연달아 나와도 카드번호로 보지 않는다', () => {
    const text = '2026-11-20 2026-11-25 2026.11.20 2026.11.25';
    expect(maskSensitive(text).masked).toBe(text);
  });

  it('점으로 나눈 카드번호도 지운다', () => {
    expect(maskSensitive('4539.1488.0343.6467')).toEqual({ masked: '[카드번호]', cardLast4: '6467' });
  });
});

describe('2차 리뷰: 승인번호 마스킹이 주변 숫자를 건드리지 않는다', () => {
  it.each([
    ['[Web발신]\n신한카드(1234)승인 홍*동 승인번호 12345678 13,500원 11/25 13:05 넷플릭스', 13500, '2026-11-25'],
    ['넷플릭스 결제\n결제일 2026.11.25\n승인번호 1234-5678 13,500원', 13500, '2026-11-25'],
    ['넷플릭스 승인번호 12345678 2026.11.25 13:05 13,500원', 13500, '2026-11-25'],
  ])('%s', (text, amount, paidOn) => {
    const result = parsePayment(text, TODAY);
    expect(result).toMatchObject({ ok: true, payment: { amount, paidOn, serviceKey: 'netflix' } });
    expect(JSON.stringify(result)).not.toContain('5678');
  });

  it.each([
    ['STARBUCKS GANGNAM\n2026-11-25 13:05\nTOTAL 5,500원\nVISA ****1234\nAPPR CODE 0A12BC', '0A12BC'],
    ['Corner Bakery\nNov 25, 2026\nTotal $12.00\nApproval # A1B2C3', 'A1B2C3'],
    ['동네빵집 12,000원 11/25 13:05 신한카드(1234) 승인코드 AB12CD', 'AB12CD'],
    ['Corner Bakery\nNov 25, 2026\nTotal $12.00\nAuth. Code: X9Y8Z7', 'X9Y8Z7'],
  ])('영숫자 승인코드가 결과에 남지 않는다: %s', (text, code) => {
    expect(JSON.stringify(parsePayment(text, TODAY)).toUpperCase()).not.toContain(code);
  });
});

describe('후속 과제', () => {
  it.each([
    ['en dash', '4539–1488–0343–6467'],
    ['빗금', '4539/1488/0343/6467'],
    ['두 칸 공백', '4539  1488  0343  6467'],
    ['밑줄', '4539_1488_0343_6467'],
  ])('카드번호 구분자: %s', (_label, pan) => {
    expect(maskSensitive(`결제 ${pan} 완료`)).toEqual({ masked: '결제 [카드번호] 완료', cardLast4: '6467' });
  });

  it('앞자리가 함께 적힌 카드에서 뒤 4자리를 고른다', () => {
    expect(maskSensitive('신한카드(5310*1234)승인').cardLast4).toBe('1234');
  });

  it("'Amount'보다 'Total'을 고른다", () => {
    const result = parsePayment('Claude Pro\nAmount $20.00\nTax $2.00\nTotal $22.00\nDate paid Nov 25, 2026', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { amount: 22, currency: 'USD' } });
  });

  it('외화 결제의 원화 환산액을 결제 금액으로 고르지 않는다', () => {
    const result = parsePayment('신한카드(1234)해외승인 USD 20.00 (승인금액 27,500원) 11/25 ANTHROPIC', TODAY);
    expect(result).toMatchObject({ ok: true, confidence: 'low', warnings: ['multiple_amounts'], payment: { amount: 20, currency: 'USD' } });
  });

  it('쉼표 소수점을 읽는다', () => {
    const result = parsePayment('Spotify\nTotal € 9,99\nDate paid Nov 25, 2026', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { amount: 9.99, currency: 'EUR' } });
  });
});

describe('후속 과제 리뷰', () => {
  it.each([
    ['신한카드(1234)승인 홍*동 29,000원 11/25 13:05 넷플릭스 문의 1544-7000/1588-8100', '1234'],
    ['신한카드(1234)승인 홍*동 29,000원 11/25 13:05 넷플릭스 문의 1544-7000  1588-8100', '1234'],
    ['Visa ending in 4242\nInvoice 2026_1125_000123\nTotal $20.00\nDate paid Nov 25, 2026\nAnthropic', '4242'],
  ])('전화번호·주문번호를 카드 끝자리로 읽지 않는다: %s', (text, last4) => {
    expect(parsePayment(text, TODAY)).toMatchObject({ ok: true, payment: { cardLast4: last4 } });
  });

  it.each([
    ['Spotify\nTotal € 9,99, Date paid Nov 25, 2026', 9.99, 'EUR'],
    ['Spotify\nTotal € 1.234,56\nDate paid Nov 25, 2026', 1234.56, 'EUR'],
    ['넷플릭스 결제 17,000원. 2026.11.25', 17000, 'KRW'],
    ['Claude\nTotal amount $22.00\nPrice $20.00\nDate paid Nov 25, 2026', 22, 'USD'],
    ['[Web발신]\n신한카드(1234)해외승인 최*혁 USD 20.00 11/25 03:12 ANTHROPIC', 20, 'USD'],
  ])('금액 표기: %s', (text, amount, currency) => {
    expect(parsePayment(text, TODAY)).toMatchObject({ ok: true, confidence: 'high', payment: { amount, currency } });
  });
});

describe('2차 후속 과제', () => {
  it.each([
    ['공백 낀 하이픈', '4539 - 1488 - 0343 - 6467'],
    ['공백 낀 en dash', '4539 – 1488 – 0343 – 6467'],
    ['공백 낀 빗금', '4539 / 1488 / 0343 / 6467'],
    ['탭', '4539\t1488\t0343\t6467'],
    ['가운뎃점', '4539·1488·0343·6467'],
  ])('카드번호 구분자: %s', (_label, pan) => {
    expect(maskSensitive(`결제 ${pan} 완료`)).toEqual({ masked: '결제 [카드번호] 완료', cardLast4: '6467' });
  });

  it('카드번호 뒤의 날짜를 함께 지우지 않는다', () => {
    const result = parsePayment('넷플릭스 17,000원\n카드 5310-12**-****-1234  2026-11-25 13:05', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { amount: 17000, paidOn: '2026-11-25', cardLast4: '1234' } });
  });

  it('카드번호 뒤의 금액을 함께 지우지 않는다', () => {
    const result = parsePayment('넷플릭스 카드 4539148803436467 170,000원 2026.11.25', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { amount: 170000, cardLast4: '6467' } });
    expect(result.maskedText).toBe('넷플릭스 카드 [카드번호] 170,000원 2026.11.25');
  });

  it('검증식을 통과하지 못한 긴 숫자열은 통째로 지우고 끝자리로 쓰지 않는다', () => {
    expect(maskSensitive('1234-5678-9012-3456 123')).toEqual({ masked: '[카드번호]', cardLast4: null });
  });
});

describe('말일 결제 구독', () => {
  it('2월에 28일로 당겨진 뒤에도 다음 결제일은 31일이다', () => {
    expect(nextBillingDate('2026-02-28', 'monthly', '2026-03-05', '2026-01-31')).toBe('2026-03-31');
    expect(dDay('2026-02-28', 'monthly', '2026-03-29', '2026-01-31')).toBe(2);
  });

  it('원래 28일에 결제하는 구독은 그대로 28일이다', () => {
    expect(nextBillingDate('2026-02-28', 'monthly', '2026-03-05', '2026-01-28')).toBe('2026-03-28');
  });

  it('리포트 추정도 같은 날짜를 쓴다', () => {
    const report = buildReport(
      [{ id: 's', name: 's', category: 'etc', amount: 1000, currency: 'KRW', billing_cycle: 'monthly', anchor_date: '2026-02-28', started_on: '2026-01-31', status: 'active' }],
      [],
      { from: '2026-03', to: '2026-03' },
      '2026-03-29',
    );
    expect(report.totals).toEqual({}); // 3/31은 아직 오지 않았다.
  });
});

describe('분기 결제를 월 결제로 보지 않는다', () => {
  it('간격이 전부 3개월이면 후보가 아니다', () => {
    const rows: PaymentRow[] = ['2026-03-10', '2026-06-10', '2026-09-10'].map((paid_on, i) => ({
      id: `q${i}`, subscription_id: null, merchant_key: '정수기', merchant: '정수기', amount: 10000, currency: 'KRW', paid_on,
    }));
    expect(detectRecurring(rows)).toEqual([]);
  });
});

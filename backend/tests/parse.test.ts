import { findService, maskSensitive, parsePayment, toRegisterPaymentArgs } from '../src';

const TODAY = '2026-11-29';

// 실제 카드사 문자 형식을 본떠 만든 합성 샘플이다. 실제 문자를 추가할 때는 이름·번호를 지우고 넣는다.
const SAMPLES: [string, string, object][] = [
  [
    '신한카드 국내 승인',
    '[Web발신]\n신한카드(1234)승인 홍*동 17,000원(일시불)11/25 13:05 넷플릭스 누적1,234,567원',
    { serviceKey: 'netflix', merchantKey: 'netflix', amount: 17000, currency: 'KRW', paidOn: '2026-11-25', cardLast4: '1234', category: 'ott' },
  ],
  [
    'KB국민카드 여러 줄',
    'KB국민카드5678승인\n최*혁님\n10,900원 일시불\n11/20 09:12\n스포티파이\n누적250,000원',
    { serviceKey: 'spotify', amount: 10900, currency: 'KRW', paidOn: '2026-11-20', cardLast4: '5678', category: 'music' },
  ],
  [
    '삼성카드',
    '삼성1234승인 최*혁\n14,900원 일시불\n11/21 18:30 유튜브프리미엄\n누적123,456원',
    { serviceKey: 'youtube_premium', amount: 14900, paidOn: '2026-11-21', cardLast4: '1234' },
  ],
  [
    '현대카드 (카드 끝자리 없음)',
    '현대카드 M 승인\n최*혁\n7,900원 일시불\n11/22 08:00\n티빙\n누적 500,000원',
    { serviceKey: 'tving', amount: 7900, paidOn: '2026-11-22', cardLast4: null },
  ],
  [
    '신한카드 해외 승인 (달러)',
    '[Web발신]\n신한카드(1234)해외승인 최*혁 USD 20.00 11/25 03:12 ANTHROPIC',
    { serviceKey: 'claude', amount: 20, currency: 'USD', paidOn: '2026-11-25', cardLast4: '1234', category: 'ai' },
  ],
  [
    '삼성카드 해외 승인 (US$)',
    '삼성1234 해외승인 최*혁\nUS$ 20.00\n11/24 CLAUDE.AI SUBSCRIPTION',
    { serviceKey: 'claude', amount: 20, currency: 'USD', paidOn: '2026-11-24', cardLast4: '1234' },
  ],
  [
    '체크카드 (잔액은 금액이 아님)',
    '카카오뱅크 체크카드(4321) 승인 11/15 07:45 7,890원 쿠팡와우 잔액 152,300원',
    { serviceKey: 'coupang_wow', amount: 7890, paidOn: '2026-11-15', cardLast4: '4321', category: 'shopping' },
  ],
  [
    '토스뱅크',
    '토스뱅크 체크카드 결제\n4,900원\n네이버플러스 멤버십\n11/18 10:00',
    { serviceKey: 'naver_plus', amount: 4900, paidOn: '2026-11-18' },
  ],
  [
    '넷플릭스 메일 영수증 (다음 결제일은 결제일이 아님)',
    '넷플릭스 결제 영수증\n결제일: 2026년 11월 25일\n요금제: 스탠다드\n결제 금액: ₩13,500\n결제 수단: •••• 1234\n다음 결제일: 2026년 12월 25일',
    { serviceKey: 'netflix', amount: 13500, currency: 'KRW', paidOn: '2026-11-25', cardLast4: '1234' },
  ],
  [
    'Anthropic 영문 영수증 (세금·소계는 금액이 아님)',
    'Receipt from Anthropic, PBC\nAmount paid $20.00\nDate paid Nov 25, 2026\nPayment method Visa - 4242\nClaude Pro $18.18\nTax $1.82\nTotal $20.00',
    { serviceKey: 'claude', amount: 20, currency: 'USD', paidOn: '2026-11-25', cardLast4: '4242' },
  ],
  [
    '연간 결제',
    'Notion 연간 결제 영수증\n결제일 2026-11-02\n합계 $96.00',
    { serviceKey: 'notion', amount: 96, currency: 'USD', paidOn: '2026-11-02', cycle: 'yearly' },
  ],
];

describe('parsePayment: 사전에 있는 서비스', () => {
  it.each(SAMPLES)('%s', (_label, text, expected) => {
    const result = parsePayment(text, TODAY);
    expect(result).toMatchObject({ ok: true, confidence: 'high', warnings: [], payment: expected });
  });

  it('샘플이 10개 이상이다', () => {
    expect(SAMPLES.length).toBeGreaterThanOrEqual(10);
  });
});

describe('parsePayment: 확인이 필요한 경우', () => {
  it('사전에 없는 가맹점은 이름을 추정하고 낮은 신뢰도로 표시한다', () => {
    const result = parsePayment(
      '[Web발신]\n신한카드(1234)승인 홍*동 55,000원(일시불)11/10 19:20 동네헬스장 누적1,289,567원',
      TODAY,
    );
    expect(result).toMatchObject({
      ok: true,
      confidence: 'low',
      warnings: ['unknown_merchant'],
      payment: { merchant: '동네헬스장', merchantKey: '동네헬스장', serviceKey: null, amount: 55000, category: 'etc' },
    });
  });

  it("'스타벅스'를 음악 서비스 '벅스'로 잘못 읽지 않는다", () => {
    const result = parsePayment('신한카드(1234)승인 홍*동 4,500원(일시불)11/25 13:05 스타벅스강남점 누적1,000원', TODAY);
    expect(result).toMatchObject({ ok: true, payment: { serviceKey: null, merchant: '스타벅스강남점' } });
  });

  it('Apple 대행 결제는 금액으로 구독을 구분하고 서비스명 입력을 요구한다', () => {
    const result = parsePayment(
      '[Web발신]\n현대카드 승인 최*혁 1,100원 일시불 11/10 04:12 APPLE.COM/BILL 누적 30,000원',
      TODAY,
    );
    expect(result).toMatchObject({
      ok: true,
      confidence: 'low',
      warnings: ['aggregator'],
      payment: { merchantKey: 'apple:1100', serviceKey: null, amount: 1100 },
    });
  });

  it('Google 대행 결제라도 서비스명이 보이면 그 서비스로 읽는다', () => {
    expect(findService('GOOGLE*YouTubePremium')?.key).toBe('youtube_premium');
    expect(findService('GOOGLE*TEMPORARY HOLD')?.key).toBe('google_play');
  });

  it('금액이 여러 개인데 합계 표시가 없으면 경고한다', () => {
    const result = parsePayment('결제 완료 넷플릭스 13,500원 쿠폰 2,000원 11/25', TODAY);
    expect(result).toMatchObject({ ok: true, warnings: ['multiple_amounts'], payment: { amount: 13500 } });
  });

  it('연도가 없는 날짜가 오늘보다 뒤면 작년으로 본다', () => {
    const result = parsePayment('신한카드(1234)승인 홍*동 17,000원(일시불)12/28 13:05 넷플릭스', '2026-01-03');
    expect(result).toMatchObject({ ok: true, payment: { paidOn: '2025-12-28' } });
  });
});

describe('parsePayment: 실패하면 저장하지 않는다', () => {
  it.each([
    ['빈 입력', '   ', 'empty'],
    ['승인 취소', '신한카드(1234)승인취소 홍*동 17,000원 11/25 넷플릭스', 'cancelled'],
    ['금액 없음', '넷플릭스 결제 안내 11/25', 'no_amount'],
    ['날짜 없음', '넷플릭스 17,000원 결제', 'no_date'],
    ['가맹점 없음', '17,000원 11/25', 'no_merchant'],
    ['결제 문자가 아님', '안녕하세요 내일 회의는 3시입니다', 'no_amount'],
  ])('%s', (_label, text, reason) => {
    expect(parsePayment(text, TODAY)).toMatchObject({ ok: false, reason });
  });

  it('실패해도 찾은 값은 수동 입력 화면에 채워 준다', () => {
    const result = parsePayment('넷플릭스 17,000원 결제', TODAY);
    expect(result).toMatchObject({ ok: false, partial: { amount: 17000, currency: 'KRW', name: '넷플릭스', serviceKey: 'netflix' } });
  });
});

describe('민감정보 마스킹', () => {
  it('카드번호와 승인번호는 결과 어디에도 남지 않는다', () => {
    const result = parsePayment(
      '카드번호 4539-1488-0343-6467 승인번호: 12345678 넷플릭스 17,000원 2026.11.25',
      TODAY,
    );
    expect(result).toMatchObject({ ok: true, payment: { cardLast4: '6467', amount: 17000, paidOn: '2026-11-25' } });
    const everything = JSON.stringify(result);
    expect(everything).not.toContain('1488');
    expect(everything).not.toContain('0343');
    expect(everything).not.toContain('12345678');
  });

  it.each([
    ['구분자 없는 16자리', '4539148803436467', '6467'],
    ['공백 구분', '4539 1488 0343 6467', '6467'],
    ['일부가 가려진 번호', '5327-12**-****-9876', '9876'],
    ['15자리 (아멕스)', '3782-822463-10005', '0005'],
  ])('%s', (_label, pan, last4) => {
    const { masked, cardLast4 } = maskSensitive(`결제 ${pan} 완료`);
    expect(masked).toBe('결제 [카드번호] 완료');
    expect(cardLast4).toBe(last4);
  });

  it('카드번호 뒤에 다른 숫자가 붙어도 지운다', () => {
    expect(maskSensitive('4539-1488-0343-6467 123456').masked).not.toContain('0343');
  });

  it('이름과 영문 승인번호도 지운다', () => {
    const { masked } = maskSensitive('최준혁님 Approval code: A1B2C3');
    expect(masked).toBe('[이름]님 [승인번호]');
  });

  it('날짜·금액·전화번호는 카드번호로 오인하지 않는다', () => {
    const text = '2026-11-25 13:05 1,234,567원 010-1234-5678';
    expect(maskSensitive(text).masked).toBe(text);
  });
});

describe('toRegisterPaymentArgs', () => {
  it('파서 결과를 register_payment 인자로 바꾼다', () => {
    const result = parsePayment(SAMPLES[0][1], TODAY);
    if (!result.ok) throw new Error('샘플 분석 실패');
    expect(toRegisterPaymentArgs(result.payment, { subscribe: true })).toEqual({
      p_merchant_key: 'netflix',
      p_merchant: '넷플릭스',
      p_amount: 17000,
      p_paid_on: '2026-11-25',
      p_currency: 'KRW',
      p_card_last4: '1234',
      p_source: 'paste',
      p_subscribe: true,
      p_name: '넷플릭스',
      p_billing_cycle: 'monthly',
      p_category: 'ott',
      p_service_key: 'netflix',
    });
  });
});

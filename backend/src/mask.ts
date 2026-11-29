/**
 * 민감정보 마스킹. 파서는 항상 마스킹한 글만 읽으므로
 * 카드번호나 승인번호가 분석 결과(가맹점명 등)에 섞여 들어갈 수 없다.
 */
export interface MaskResult {
  /** 화면 미리보기용. 저장하지 않는다. */
  masked: string;
  /** 카드 끝 4자리. 못 찾으면 null. */
  cardLast4: string | null;
}

// 13~19자리 카드번호. 일부가 * 또는 x로 가려진 것도 잡는다 (1234-56**-****-7890).
// 묶음을 3자리 이상으로 잡아서 '2026-11-20 2026-11-25' 같은 날짜 나열을 카드번호로 보지 않는다.
// 구분자는 공백, 탭, 점, 가운뎃점, 하이픈, en·em dash, 빗금, 밑줄을 세 글자까지 받는다 ('1234 - 5678').
const PAN = /\d[\d*xX]{3}(?:[ \t.·\-–—/_]{0,3}[\d*xX]{3,6}){2,4}/g;
const PAN_SEPARATORS = /[ \t.·\-–—/_]/g;
// 숫자 승인번호는 8자리 한 덩어리이거나 '1234 5678'처럼 4자리 둘이다. 그 뒤의 금액·날짜 숫자는 건드리지 않는다.
const APPROVAL =
  /(승인\s?(?:번호|코드|no\.?|#)|appr(?:oval)?\.?\s?(?:code|no\.?|number|id|#)|auth(?:orization)?\.?\s?(?:code|no\.?|number|id|#))\s*[:：#]?\s*(?:(?:\d{4}[ -]\d{4}|\d{4,16})(?!\d)|[0-9A-Za-z]{4,12})/gi;
const NAME = /[가-힣*]{2,4}(?=\s?님)/g;

const LAST4_PATTERNS = [
  // 괄호 숫자는 카드·은행 이름 바로 뒤에 있을 때만 끝자리로 본다. '(2026)' 같은 연도를 피한다.
  // '(5310*1234)'처럼 앞자리가 함께 적혀 있으면 뒤 4자리를 고른다.
  /(?:카드|체크|뱅크|은행)\s?\(?(?:\d{4}\*+)?(\d{4})\)?(?!\d)/,
  /(?:^|\D)(\d{4})\s?(?:해외\s?)?승인/,
  /[*•xX]{2,}[ -]?(\d{4})(?!\d)/,
  /(?:끝자리|ending in|ends with)\s?(\d{4})(?!\d)/i,
  /(?:visa|master(?:card)?|amex)\s?[-–]?\s?(\d{4})(?!\d)/i,
];

/** 카드번호 검증식(Luhn). 전화번호나 주문번호를 카드번호로 착각해 끝자리를 잘못 뽑지 않게 한다. */
function passesLuhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0;
}

/** 지우는 것은 넓게, 끝자리로 믿는 것은 좁게: 일부가 가려졌거나 검증식을 통과한 번호만 믿는다. */
function isTrusted(compact: string): boolean {
  return /[*xX]/.test(compact) || passesLuhn(compact);
}

/** 13자리 이상이면 카드번호로 본다. 뒤에 다른 숫자가 붙어 길어져도 지우는 쪽이 안전하다. */
function isPan(match: string): boolean {
  return match.replace(PAN_SEPARATORS, '').length >= 13;
}

export function maskSensitive(text: string): MaskResult {
  let cardLast4: string | null = null;

  let masked = text.replace(PAN, (match) => {
    if (!isPan(match)) return match;
    // 카드번호 뒤에 붙은 연도나 금액까지 지우지 않도록, 앞에서부터 카드번호로 믿을 수 있는 데까지만 지운다.
    let compact = '';
    for (const group of match.matchAll(/[\d*xX]+/g)) {
      compact += group[0];
      if (compact.length >= 13 && compact.length <= 19 && isTrusted(compact)) {
        if (!cardLast4 && /^\d{4}$/.test(compact.slice(-4))) cardLast4 = compact.slice(-4);
        return '[카드번호]' + match.slice(group.index + group[0].length);
      }
    }
    // 믿을 만한 번호는 아니지만 13자리가 넘는 숫자열이다. 끝자리로 쓰지는 않고 통째로 지운다.
    return '[카드번호]';
  });

  if (!cardLast4) {
    for (const pattern of LAST4_PATTERNS) {
      const found = masked.match(pattern);
      if (found) {
        cardLast4 = found[1];
        break;
      }
    }
  }

  masked = masked.replace(APPROVAL, '[승인번호]').replace(NAME, '[이름]');
  return { masked, cardLast4 };
}

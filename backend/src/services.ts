/**
 * 구독 서비스 사전. 결제 문자에 찍히는 가맹점명(별칭)으로 서비스를 찾는다.
 * 별칭은 소문자로 적는다. 실제 문자에서 새 표기를 발견하면 여기에 추가하고
 * tests/parse.test.ts에 샘플을 하나 넣는다.
 */
export type Category =
  | 'ott'
  | 'music'
  | 'ai'
  | 'cloud'
  | 'productivity'
  | 'shopping'
  | 'reading'
  | 'education'
  | 'game'
  | 'etc';

export interface ServiceDef {
  key: string;
  name: string;
  category: Category;
  aliases: string[];
  /** Apple, Google Play처럼 여러 구독을 한 가맹점명으로 대신 결제하는 곳. */
  aggregator?: true;
}

export const SERVICES: ServiceDef[] = [
  { key: 'netflix', name: '넷플릭스', category: 'ott', aliases: ['netflix', '넷플릭스'] },
  {
    key: 'youtube_premium',
    name: '유튜브 프리미엄',
    category: 'ott',
    aliases: ['youtube premium', 'youtubepremium', 'google*youtube', 'youtube', '유튜브프리미엄', '유튜브'],
  },
  { key: 'disney_plus', name: '디즈니+', category: 'ott', aliases: ['disney plus', 'disneyplus', 'disney+', '디즈니플러스', '디즈니+'] },
  { key: 'tving', name: '티빙', category: 'ott', aliases: ['tving', '티빙'] },
  { key: 'wavve', name: '웨이브', category: 'ott', aliases: ['wavve', '콘텐츠웨이브', '웨이브'] },
  { key: 'watcha', name: '왓챠', category: 'ott', aliases: ['watcha', '왓챠'] },
  { key: 'laftel', name: '라프텔', category: 'ott', aliases: ['laftel', '라프텔'] },
  { key: 'apple_tv', name: 'Apple TV+', category: 'ott', aliases: ['apple tv', '애플tv'] },

  { key: 'spotify', name: '스포티파이', category: 'music', aliases: ['spotify', '스포티파이'] },
  { key: 'melon', name: '멜론', category: 'music', aliases: ['melon', '멜론'] },
  { key: 'genie', name: '지니뮤직', category: 'music', aliases: ['genie music', '지니뮤직'] },
  { key: 'flo', name: 'FLO', category: 'music', aliases: ['flo', '드림어스컴퍼니'] },
  { key: 'bugs', name: '벅스', category: 'music', aliases: ['bugs', '벅스'] },
  { key: 'apple_music', name: 'Apple Music', category: 'music', aliases: ['apple music', '애플뮤직'] },

  { key: 'claude', name: 'Claude', category: 'ai', aliases: ['claude', 'anthropic', '클로드'] },
  { key: 'chatgpt', name: 'ChatGPT', category: 'ai', aliases: ['chatgpt', 'openai', '챗gpt', '챗지피티'] },
  { key: 'cursor', name: 'Cursor', category: 'ai', aliases: ['cursor'] },
  { key: 'github', name: 'GitHub', category: 'ai', aliases: ['github', '깃허브'] },
  { key: 'perplexity', name: 'Perplexity', category: 'ai', aliases: ['perplexity', '퍼플렉시티'] },
  { key: 'midjourney', name: 'Midjourney', category: 'ai', aliases: ['midjourney', '미드저니'] },

  { key: 'icloud', name: 'iCloud+', category: 'cloud', aliases: ['icloud', '아이클라우드'] },
  { key: 'google_one', name: 'Google One', category: 'cloud', aliases: ['google one', 'google*google one', '구글원'] },
  { key: 'dropbox', name: 'Dropbox', category: 'cloud', aliases: ['dropbox', '드롭박스'] },

  { key: 'notion', name: 'Notion', category: 'productivity', aliases: ['notion', '노션'] },
  {
    key: 'microsoft_365',
    name: 'Microsoft 365',
    category: 'productivity',
    aliases: ['microsoft 365', 'microsoft*365', 'office 365', '마이크로소프트 365'],
  },
  { key: 'adobe', name: 'Adobe', category: 'productivity', aliases: ['adobe', '어도비'] },

  { key: 'coupang_wow', name: '쿠팡 와우', category: 'shopping', aliases: ['coupang wow', '쿠팡와우', '와우멤버십'] },
  { key: 'naver_plus', name: '네이버플러스 멤버십', category: 'shopping', aliases: ['naver plus', '네이버플러스'] },

  { key: 'millie', name: '밀리의 서재', category: 'reading', aliases: ['millie', '밀리의서재'] },
  { key: 'ridi_select', name: '리디셀렉트', category: 'reading', aliases: ['ridi select', 'ridiselect', '리디셀렉트'] },
  { key: 'duolingo', name: 'Duolingo', category: 'education', aliases: ['duolingo', '듀오링고'] },
  { key: 'nintendo', name: 'Nintendo Switch Online', category: 'game', aliases: ['nintendo', '닌텐도'] },

  { key: 'apple', name: 'Apple 결제', category: 'etc', aliases: ['apple.com/bill', 'apple.com', 'itunes.com', '애플코리아'], aggregator: true },
  { key: 'google_play', name: 'Google Play 결제', category: 'etc', aliases: ['google play', 'googleplay', 'google*', '구글플레이', '구글페이먼트'], aggregator: true },
];

const ALNUM = /[a-z0-9]/;
const HANGUL = /[가-힣]/;

/** 별칭이 단어 경계에서 시작·끝나는지 본다. '스타벅스'의 '벅스', 'florist'의 'flo'를 걸러낸다. */
function matchesAt(text: string, alias: string, at: number): boolean {
  const before = at > 0 ? text[at - 1] : '';
  const after = text[at + alias.length] ?? '';
  const first = alias[0];
  const last = alias[alias.length - 1];
  if (HANGUL.test(first)) return !HANGUL.test(before);
  if (ALNUM.test(first) && ALNUM.test(before)) return false;
  if (ALNUM.test(last) && ALNUM.test(after)) return false;
  return true;
}

function includesAlias(text: string, alias: string): boolean {
  for (let at = text.indexOf(alias); at !== -1; at = text.indexOf(alias, at + 1)) {
    if (matchesAt(text, alias, at)) return true;
  }
  return false;
}

/**
 * 글에서 서비스를 찾는다. 여러 개가 걸리면 별칭이 가장 긴 쪽을 고르고,
 * 결제 대행(aggregator)은 다른 서비스가 하나도 안 걸렸을 때만 고른다.
 */
export function findService(text: string): ServiceDef | null {
  const lower = text.toLowerCase().replace(/\s+/g, ' ');
  // 한글 가맹점명은 띄어쓰기가 제각각이라 공백을 없앤 글에서도 찾는다.
  const squashed = lower.replace(/ /g, '');
  let best: { service: ServiceDef; length: number } | null = null;
  for (const service of SERVICES) {
    for (const alias of service.aliases) {
      const hit = includesAlias(lower, alias) || (HANGUL.test(alias) && includesAlias(squashed, alias));
      if (!hit) continue;
      const better =
        !best ||
        (best.service.aggregator && !service.aggregator) ||
        (!!best.service.aggregator === !!service.aggregator && alias.length > best.length);
      if (better) best = { service, length: alias.length };
    }
  }
  return best ? best.service : null;
}

export function getService(key: string | null | undefined): ServiceDef | null {
  return (key && SERVICES.find((service) => service.key === key)) || null;
}

/** 가맹점명에서 공백·기호를 빼고 소문자로 만든 비교용 값. */
export function normalizeMerchant(merchant: string): string {
  return merchant.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
}

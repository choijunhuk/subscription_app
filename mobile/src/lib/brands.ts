// 서비스 이름/키 → 로고와 색을 찾는다. 로고 데이터는 brand-icons.ts(자동 생성)에서 온다.
import { SERVICES } from '@/lib/backend';
import { BRAND_ICONS, type BrandIcon } from '@/lib/brand-icons';

/** 로고가 없는 서비스의 타일 색 (카테고리별) */
export const CATEGORY_COLOR: Record<string, string> = {
  ott: '#E11D48',
  music: '#16A34A',
  ai: '#7C3AED',
  cloud: '#0284C7',
  productivity: '#D97706',
  shopping: '#EA580C',
  reading: '#65A30D',
  education: '#0891B2',
  game: '#9333EA',
  etc: '#64748B',
};

export const CATEGORY_TEXT_COLOR: Record<string, string> = {
  ott: '#E11D48',
  music: '#15803D',
  ai: '#7C3AED',
  cloud: '#0369A1',
  productivity: '#B45309',
  shopping: '#C2410C',
  reading: '#4D7C0F',
  education: '#0E7490',
  game: '#7E22CE',
  etc: '#475569',
};

/**
 * 서비스 키나 이름으로 로고 키를 찾는다. 키가 없으면 사전의 이름·별칭으로 한 번 더 찾는다.
 * 로고가 없으면 null.
 */
export function brandKeyOf(serviceKey: string | null | undefined, name: string): string | null {
  if (serviceKey && BRAND_ICONS[serviceKey]) return serviceKey;
  const n = name.trim().toLowerCase();
  if (!n) return null;
  // 정확히 같은 이름/별칭을 먼저 찾고, 없으면 이름이 포함된 서비스를 찾는다 (예: 'Spotify Premium' → Spotify).
  // 대행 결제(Apple, Google Play)는 포함 검사에서 빼서 다른 서비스 이름에 잘못 붙지 않게 한다.
  const exact = SERVICES.find((s) => s.name.toLowerCase() === n || s.aliases.includes(n));
  if (exact && BRAND_ICONS[exact.key]) return exact.key;
  let best: { key: string; len: number } | null = null;
  for (const s of SERVICES) {
    if (s.aggregator || !BRAND_ICONS[s.key]) continue;
    const terms = [s.name.toLowerCase(), ...s.aliases].filter((t) => t.length >= 4);
    for (const t of terms) {
      if (n.includes(t) && (!best || t.length > best.len)) best = { key: s.key, len: t.length };
    }
  }
  return best ? best.key : null;
}

export function brandOf(serviceKey: string | null | undefined, name: string): BrandIcon | null {
  const key = brandKeyOf(serviceKey, name);
  return key ? BRAND_ICONS[key] : null;
}

/** 배경색 밝기(0~1)로 로고 색을 고른다. 밝은 배경에는 어두운 로고를 쓴다. */
export function luminanceOf(hex: string): number {
  const v = parseInt(hex, 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = channel((v >> 16) & 255);
  const g = channel((v >> 8) & 255);
  const b = channel(v & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

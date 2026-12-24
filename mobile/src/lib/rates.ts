// 외화 구독을 원화로 보여 주기 위한 환율. 유럽중앙은행 고시를 제공하는 무료 API(frankfurter.dev)를 쓴다.
// 통화 코드만 보내고 구독 정보는 보내지 않는다.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { localToday } from '@/lib/backend';

export interface Rate {
  /** 1단위의 원화 금액. */
  krw: number;
  /** 환율이 고시된 날짜. */
  date: string;
  fetchedOn: string;
}

export type Rates = Record<string, Rate>;

const STORAGE_KEY = 'krw-rates';
const TIMEOUT_MS = 5000;

async function readCache(): Promise<Rates> {
  try {
    return JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}') as Rates;
  } catch {
    return {};
  }
}

async function fetchRate(currency: string): Promise<Rate> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(currency)}&symbols=KRW`, {
      signal: controller.signal,
    });
    const body = (await res.json()) as { date?: string; rates?: { KRW?: number } };
    const krw = body.rates?.KRW;
    if (!res.ok || typeof krw !== 'number' || !(krw > 0) || !body.date) throw new Error(`환율 응답 오류 (${res.status})`);
    return { krw, date: body.date, fetchedOn: localToday() };
  } finally {
    clearTimeout(timer);
  }
}

/** 하루에 한 번만 새로 받는다. 실패하면 저장해 둔 환율을 쓰고, 그것도 없으면 그 통화는 뺀다. */
export async function fetchKrwRates(currencies: string[]): Promise<Rates> {
  const wanted = [...new Set(currencies)].filter((c) => c !== 'KRW');
  if (wanted.length === 0) return {};
  const cache = await readCache();
  const stale = wanted.filter((c) => cache[c]?.fetchedOn !== localToday());
  const fresh = await Promise.allSettled(stale.map(fetchRate));
  fresh.forEach((r, i) => {
    if (r.status === 'fulfilled') cache[stale[i]] = r.value;
  });
  if (fresh.some((r) => r.status === 'fulfilled')) {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache)).catch(() => undefined);
  }
  return Object.fromEntries(wanted.filter((c) => cache[c]).map((c) => [c, cache[c]]));
}

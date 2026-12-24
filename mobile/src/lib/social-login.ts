import type { Provider } from '@supabase/supabase-js';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { isDemoMode } from '@/lib/config';
import { getSupabase } from '@/lib/supabase';

/**
 * 간편 로그인. 카카오와 네이버는 Supabase에 직접 추가한 로그인(custom:)으로 연결한다.
 * Supabase에 들어 있는 카카오 로그인은 이메일 권한을 항상 요구하는데, 그 권한은 비즈 앱만 받을 수 있다.
 */
const PROVIDERS = {
  kakao: { provider: 'custom:kakao', label: '카카오 계정' },
  google: { provider: 'google', label: 'Google 계정' },
  naver: { provider: 'custom:naver', label: '네이버 계정' },
} as const satisfies Record<string, { provider: Provider; label: string }>;

export type Social = keyof typeof PROVIDERS;

const ALL = Object.keys(PROVIDERS) as Social[];
const configured = (process.env.EXPO_PUBLIC_SOCIAL ?? '').split(',').map((s) => s.trim());

/** 화면에 보일 버튼. 서버 등록이 끝나지 않은 로그인은 눌러도 오류만 나므로 감춘다. */
export const enabledSocials = isDemoMode ? ALL : ALL.filter((s) => configured.includes(s));

export function socialLabel(provider: string | undefined): string | null {
  return ALL.map((s) => PROVIDERS[s]).find((p) => p.provider === provider)?.label ?? null;
}

// 웹에서는 로그인 창이 이 앱의 주소로 돌아온 뒤 스스로 닫히게 한다. 휴대폰에서는 아무 일도 하지 않는다.
WebBrowser.maybeCompleteAuthSession();

/** 브라우저에서 로그인을 마친 뒤 돌아올 이 앱의 주소. */
function returnAddress(): string {
  // Android용 Expo Go(58.0.7)는 스스로를 설치된 앱이라고 알려서, createURL이 열 수 없는 주소를 만든다.
  if (!isRunningInExpoGo()) return Linking.createURL('login');
  const host = Constants.expoConfig?.hostUri ?? '';
  // Supabase는 127.0.0.1이 아닌 IP 주소로는 돌려보내지 않는다. 휴대폰의 Expo Go가 여기에 걸린다.
  if (!host.startsWith('127.0.0.1')) {
    throw new Error('Expo Go에서는 간편 로그인을 쓸 수 없습니다. 이메일로 로그인해 주세요.');
  }
  return `exp://${host}/--/login`;
}

function failed(reason: unknown): Error {
  console.warn('간편 로그인 실패', reason);
  return new Error('로그인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
}

/** 브라우저에서 로그인하고 돌아오면 세션을 저장한다. 사용자가 창을 닫거나 취소하면 아무 일도 하지 않는다. */
export async function signInWithSocial(social: Social): Promise<void> {
  const { auth } = getSupabase();
  const redirectTo = returnAddress();
  const { data, error } = await auth.signInWithOAuth({
    provider: PROVIDERS[social].provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw failed(error);

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return;

  const params = Linking.parse(result.url).queryParams ?? {};
  // 사용자가 취소하면 access_denied만 온다. 서버가 거절한 경우에는 error_code가 함께 온다.
  if (params.error === 'access_denied' && !params.error_code) return;
  if (typeof params.code !== 'string') throw failed(params);
  const { error: exchangeError } = await auth.exchangeCodeForSession(
    params.code,
    data.flowId ? { flowId: data.flowId } : undefined,
  );
  if (exchangeError) throw failed(exchangeError);
}

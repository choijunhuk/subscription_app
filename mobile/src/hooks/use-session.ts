import type { Session } from '@supabase/supabase-js';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { demoAuth } from '@/lib/demo-auth';
import { isDemoMode } from '@/lib/config';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

/**
 * 현재 로그인 상태를 구독한다.
 * 데모 모드에서는 가상 로그인(demo-auth)을, 아니면 Supabase 세션을 본다.
 */
export function useSession() {
  const demoEmail = useSyncExternalStore(
    (cb) => (isDemoMode ? demoAuth.subscribe(cb) : () => undefined),
    () => (isDemoMode ? demoAuth.getEmail() : null),
    () => null,
  );

  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!isDemoMode && isSupabaseConfigured);
  // 로그아웃이 확인된 경우만 true. 오프라인이라 세션을 못 읽은 것과 구분한다.
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    if (isDemoMode || !isSupabaseConfigured) return;
    const sb = getSupabase();

    sb.auth
      .getSession()
      .then(({ data, error }) => {
        setSession(data.session);
        if (!data.session && !error) setSignedOut(true);
      })
      // 저장된 로그인 정보를 못 읽으면 로그인 화면을 보여 준다.
      .catch((e: unknown) => console.warn('로그인 상태를 읽지 못했습니다.', e))
      .finally(() => setLoading(false));

    const { data: sub } = sb.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_OUT') setSignedOut(true);
      else if (next) setSignedOut(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (isDemoMode) {
    return {
      session: null,
      loading: false,
      signedIn: demoEmail !== null,
      signedOut: demoEmail === null,
      email: demoEmail,
    };
  }
  return {
    session,
    loading,
    signedIn: session !== null,
    signedOut,
    email: session?.user.email ?? null,
  };
}

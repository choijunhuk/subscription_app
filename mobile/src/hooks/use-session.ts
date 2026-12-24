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

  useEffect(() => {
    if (isDemoMode || !isSupabaseConfigured) return;
    const sb = getSupabase();

    // 세션 확인에 실패해도 로딩 화면에 멈추지 않도록 로그인 화면으로 넘긴다.
    sb.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setLoading(false));

    const { data: sub } = sb.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (isDemoMode) {
    return {
      session: null,
      loading: false,
      signedIn: demoEmail !== null,
      email: demoEmail,
    };
  }
  return {
    session,
    loading,
    signedIn: session !== null,
    email: session?.user.email ?? null,
  };
}

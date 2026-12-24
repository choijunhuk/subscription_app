import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../../backend/src/database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** 환경 변수가 설정되어 있는지. false면 설정 안내 화면을 보여 준다. */
export const isSupabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient<Database> | null = null;

/**
 * Supabase 클라이언트를 돌려준다. 처음 호출할 때 만든다.
 * anon key만 앱에 둔다. service_role key는 앱에 넣지 않는다 (backend/README.md 참고).
 */
export function getSupabase(): SupabaseClient<Database> {
  if (!url || !anonKey) {
    throw new Error('Supabase 설정이 없습니다. mobile/.env.local을 확인하세요.');
  }
  if (!client) {
    client = createClient<Database>(url, anonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        // 간편 로그인이 앱으로 돌아올 때 토큰 대신 한 번만 쓰는 코드를 받는다.
        flowType: 'pkce',
      },
    });
  }
  return client;
}

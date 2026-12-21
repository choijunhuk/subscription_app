// 데모 모드 전용 가상 로그인. Supabase와 연결되지 않으며 기기 메모리에만 머문다.
// 계정: you@example.com / 123456 (화면 확인용 테스트 계정)
export const DEMO_EMAIL = 'you@example.com';
const DEMO_PASSWORD = '123456';

let signedInEmail: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export const demoAuth = {
  getEmail: () => signedInEmail,

  /** 계정이 맞으면 로그인하고 true를 돌려준다. */
  signIn(email: string, password: string): boolean {
    if (email.trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD) {
      signedInEmail = DEMO_EMAIL;
      emit();
      return true;
    }
    return false;
  },

  signOut() {
    signedInEmail = null;
    emit();
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** Supabase 오류와 기타 오류를 사용자에게 보일 한국어 문장으로 바꾼다. */
export function describeError(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as { code?: string; message?: string };
    if (e.code === '42501') return '로그인이 필요합니다. 다시 로그인해 주세요.';
    if (e.code === '23514') return '입력값을 확인해 주세요. (금액, 결제일, 카드 끝 4자리, 이름 길이)';
    if (e.message === 'Invalid login credentials') return '이메일 또는 비밀번호가 맞지 않습니다.';
    if (e.message?.includes('User already registered')) return '이미 가입된 이메일입니다.';
    if (e.message?.includes('Password should be at least')) return '비밀번호는 6자 이상이어야 합니다.';
    if (e.message?.includes('Network request failed')) return '네트워크 연결을 확인해 주세요.';
    if (e.message) return e.message;
  }
  return '알 수 없는 오류가 발생했습니다.';
}

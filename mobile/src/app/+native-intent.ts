/**
 * 다른 앱에서 '공유'로 문자를 보내면 추가 화면을 연다. 내용은 추가 화면이 꺼내 읽는다.
 * 간편 로그인에서 돌아온 주소(…/login?code=…)는 화면이 아니므로 첫 화면을 연다. 코드는 social-login이 읽는다.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  if (/\/login[?#]/.test(path)) return '/';
  try {
    return new URL(path).hostname === 'expo-sharing' ? '/add' : path;
  } catch {
    return path;
  }
}

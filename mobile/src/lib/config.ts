/**
 * 데모 모드: 로그인과 Supabase 없이, 기기 메모리에 든 샘플 데이터로 앱을 확인한다.
 * mobile/.env.local에 EXPO_PUBLIC_DEMO=1을 넣으면 켜진다. 저장한 내용은 앱을 닫으면 사라진다.
 */
export const isDemoMode = process.env.EXPO_PUBLIC_DEMO === '1';

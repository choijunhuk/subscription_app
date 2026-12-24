# 구독 관리 — 모바일 앱 (Expo)

결제 문자를 붙여넣으면 금액·날짜·서비스를 찾아 구독 목록을 만들고, 결제일 알림과 월별 리포트를 보여 주는 앱입니다.
백엔드(Supabase, `../backend`)와 같은 저장소에 있습니다.

## 실행 방법

```bash
cd mobile
npm install
npx expo start
```

터미널에 나오는 QR 코드를 **Expo Go** 앱으로 스캔하면 휴대폰에서 바로 열립니다.
SDK 58 기준이므로 Expo Go도 SDK 58 버전이어야 합니다.

### 데모 모드 (백엔드 없이 확인)

`mobile/.env.local` 파일에 아래 한 줄을 넣으면 Supabase 없이 샘플 데이터로 앱을 볼 수 있습니다.

```
EXPO_PUBLIC_DEMO=1
```

- 로그인 계정: `you@example.com` / `123456` (데모 전용 가상 계정)
- 추가·확정·해지 등 변경 내용은 앱을 닫으면 사라집니다.
- `.env.local`은 git에 올라가지 않습니다.

### Supabase 연결

`.env.example`을 참고해 `mobile/.env.local`에 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_ANON_KEY`를 넣습니다.
앱에는 anon key만 둡니다. service_role key는 넣지 않습니다.

## 화면

| 탭 | 내용 |
| --- | --- |
| 구독 | 이번 달 예상 지출, 다음 결제, 구독 후보 확정·제외, 구독 목록(알림 기간 변경, 해지) |
| 추가 | 결제 문자 붙여넣기 → 분석 → 확인·수정 → 저장. 직접 입력도 가능 |
| 리포트 | 최근 6개월 월별·서비스별·카테고리별 지출 (통화별로 따로 계산, 환율 환산 없음) |
| 설정 | 계정, 결제일 알림 권한, 로그아웃 |

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `npx expo start` | 개발 서버 실행 |
| `npx tsc --noEmit` | 타입 검사 |
| `npx expo lint` | ESLint |
| `npx expo-doctor` | 의존성·설정 점검 |
| `npm run gen:icons` | 서비스 로고(`src/lib/brand-icons.ts`) 다시 생성 |

## 폴더 구조

```
src/
  app/          화면 (Expo Router 파일 기반 라우팅)
  components/   공용 UI, 로고 타일, 탭 바
  hooks/        로그인 상태, 테마
  lib/          데이터 접근, 계산 로직, 알림, 로고 매핑
  constants/    색상, 간격
scripts/        로고 데이터 생성 스크립트
```

- `lib/data.ts`만 Supabase와 데모 저장소를 나눠 호출합니다. 화면 코드는 여기만 가져다 씁니다.
- 결제 문자 분석, 반복 결제 감지, 리포트 계산은 `../backend/src`에 있고 `lib/backend.ts`로 다시 내보냅니다.
- 로고는 `simple-icons`(CC0 SVG)에서 가져옵니다. 목록에 없는 서비스는 카테고리 색과 첫 글자로 표시합니다.

## 알려진 한계

- 웹(브라우저)에서는 탭 바가 화면 위쪽에 뜹니다. 실제 확인은 휴대폰(Expo Go)을 기준으로 합니다.
- 결제일 알림은 기기 안에서 예약합니다. 서버 푸시는 쓰지 않습니다.
- 외화 구독은 환율을 적용하지 않고 원화 합계에서 뺍니다.

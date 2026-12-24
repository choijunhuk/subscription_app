# backend

구독 관리 앱의 백엔드다. 따로 운영하는 서버는 없다. 결제 문자 분석은 기기에서 하고 분석 결과만 Supabase에 저장한다. AI 분석만 Supabase Edge Function에서 Claude를 부른다.

| 경로 | 내용 |
|---|---|
| `src/parse.ts` | 결제 문자·영수증에서 금액, 통화, 날짜, 서비스, 카드 끝 4자리 추출 |
| `src/mask.ts` | 카드번호, 승인번호, 이름 마스킹 |
| `src/services.ts` | 구독 서비스 사전 |
| `src/recurrence.ts` | 반복 결제 판단, 구독 후보 생성 |
| `src/dates.ts` | 다음 결제일, D-day 계산 |
| `src/report.ts` | 월별·서비스별·카테고리별 지출 집계 |
| `src/database.types.ts` | DB 스키마에서 생성한 타입 (직접 고치지 않는다) |
| `supabase/migrations/` | 테이블, 권한(RLS), 저장 함수 |
| `supabase/functions/analyze-subscriptions/` | 로그인한 사용자의 구독을 읽어 Claude에게 절약 방법을 묻는 함수 |
| `supabase/tests/` | 권한과 저장 함수 검증 |
| `tests/` | 파서, 마스킹, 반복 결제, 날짜, 집계 단위 테스트 (리뷰에서 나온 회귀 테스트 포함) |
| `docs/spec.md` | 기획 구체화와 백엔드 설계 |
| `docs/frontend-contract.md` | 프론트엔드가 호출하는 함수와 쿼리 |

## 실행

```bash
cd backend
npm install
npm run check      # 타입 검사 + 단위 테스트
```

DB 테스트는 Docker와 Supabase CLI가 필요하다.

```bash
npm run db:start   # 로컬 DB를 띄우고 migrations를 적용한다
npm run db:test    # 권한(RLS)과 저장 함수 검증
npm run db:stop
```

스키마를 고쳤을 때:

```bash
npm run db:reset   # migrations를 처음부터 다시 적용
npm run db:test
npm run db:types   # src/database.types.ts 다시 생성
```

## 실제 Supabase 프로젝트에 반영

1. [supabase.com](https://supabase.com)에서 프로젝트를 만든다.
2. `supabase login` 후 `supabase link --project-ref <프로젝트 ref>`
3. `supabase db push`
4. 프로젝트 설정의 URL과 anon key를 앱의 환경 변수에 넣는다. service_role key는 앱에 넣지 않는다.

## AI 분석 켜기 (선택)

앱의 "AI에게 물어보기"는 Claude API 키가 있어야 동작한다. 키가 없으면 앱에 지금은 쓸 수 없다는 안내가 나오고 다른 기능은 그대로 쓸 수 있다.

1. [Claude Console](https://platform.claude.com)에서 API 키를 만들고, 월 사용 한도를 정한다. 부를 때마다 돈이 든다.
2. `supabase secrets set --env-file <키를 적은 파일>`로 `ANTHROPIC_API_KEY`를 넣는다. 키를 앱, 코드, git에 넣지 않는다.
3. `supabase functions deploy analyze-subscriptions`

- 한 사람이 24시간에 5번까지 부를 수 있다. 답을 받지 못한 요청도 한 번으로 센다. 횟수는 `ai_usage` 테이블에만 남고 구독 내용이나 답은 저장하지 않는다.
- Claude로 보내는 것은 서비스 이름, 금액, 통화, 주기, 종류, 함께 내는 사람 수와 그것으로 계산한 1년 비용이다. 이메일, 카드번호, 결제 문자는 보내지 않는다.

## 간편 로그인 켜기 (선택)

로그인 화면의 카카오·Google·네이버 버튼은 `mobile/.env.local`의 `EXPO_PUBLIC_SOCIAL`에 적은 것만 보인다. 아래에서 등록을 마친 것만 적는다.

세 곳 모두 돌아올 주소(Redirect URI, Callback URL)로 `https://<프로젝트 ref>.supabase.co/auth/v1/callback`을 넣는다. 발급받은 비밀 키는 Supabase 화면에만 넣고 앱, 코드, git에 넣지 않는다.

1. **Supabase**: Authentication > URL Configuration의 Redirect URLs에 `subscriptionapp://login`을 추가한다. `exp://**`는 추가하지 않는다. 다른 사람의 Expo 주소로 로그인 정보가 넘어갈 수 있다.
2. **Google**: [Google Auth Platform](https://console.cloud.google.com/auth/clients)에서 Web application 클라이언트를 만든다. Client ID와 Secret을 Supabase의 Authentication > Sign In / Providers > Google에 넣는다. Google 쪽 Audience가 Testing이면 등록한 테스트 사용자만 로그인할 수 있다.
3. **카카오**: [카카오디벨로퍼스](https://developers.kakao.com)에서 앱을 만들고 카카오 로그인과 OpenID Connect를 모두 켠다. REST API 키에 Redirect URI를 등록하고 클라이언트 시크릿을 확인한다.
4. **네이버**: [네이버 개발자센터](https://developers.naver.com/apps/#/register)에서 사용 API로 네이버 로그인을, 환경으로 웹을 골라 등록한다. 검수를 받기 전에는 등록한 사람과 멤버로 추가한 네이버 아이디만 로그인할 수 있다.

카카오와 네이버는 Supabase의 같은 화면에서 New Provider > Auto-discovery (OIDC)로 추가한다.

| 항목 | 카카오 | 네이버 |
|---|---|---|
| Identifier | `custom:kakao` | `custom:naver` |
| Issuer URL | `https://kauth.kakao.com` | `https://nid.naver.com` |
| Client ID / Secret | REST API 키 / 클라이언트 시크릿 | Client ID / Client Secret |
| Scopes | `openid` | `openid` |
| 이메일 없는 사용자 허용 | 켜기 | 켜기 |

Supabase에 들어 있는 Kakao 항목은 쓰지 않는다. 이메일 권한을 항상 요구하는데, 그 권한은 비즈 앱만 받을 수 있다. 두 로그인은 이메일을 받지 않으므로, 같은 사람이 이메일이나 Google로 가입하면 다른 계정이 된다.

간편 로그인은 `npx expo run:android`나 `npx expo run:ios`로 설치한 앱에서 쓴다. 휴대폰의 Expo Go에서는 Supabase가 앱으로 돌려보내지 않아 쓸 수 없다. 이 컴퓨터의 시뮬레이터에서는 `npx expo start --localhost`로 켜면 Expo Go에서도 된다.

## 파서에 샘플 추가

실제 결제 문자에서 파서가 틀린 경우를 발견하면:

1. 이름과 번호를 지운 문자를 `tests/parse.test.ts`의 `SAMPLES`에 기대값과 함께 넣는다.
2. 가맹점 표기가 새로운 것이면 `src/services.ts`의 `aliases`에 추가한다.
3. `npm run check`

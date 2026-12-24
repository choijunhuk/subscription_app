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

## 파서에 샘플 추가

실제 결제 문자에서 파서가 틀린 경우를 발견하면:

1. 이름과 번호를 지운 문자를 `tests/parse.test.ts`의 `SAMPLES`에 기대값과 함께 넣는다.
2. 가맹점 표기가 새로운 것이면 `src/services.ts`의 `aliases`에 추가한다.
3. `npm run check`

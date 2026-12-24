# 프론트엔드 연동 안내

프론트엔드가 백엔드에서 가져다 쓰는 함수와 쿼리를 화면 순서대로 적는다. 설계 배경은 [spec.md](spec.md)에 있다.

## 준비

Expo 프로젝트가 저장소 루트에 있으면 상대 경로로 가져온다. 백엔드 모듈은 외부 패키지를 쓰지 않으므로 따로 설치할 것이 없다.

```ts
import { parsePayment, toRegisterPaymentArgs } from './backend/src';
import type { Database } from './backend/src/database.types';
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);
```

Expo 프로젝트를 하위 폴더에 두면 `metro.config.js`의 `watchFolders`에 `backend`를 추가해야 한다.

날짜는 전부 `'YYYY-MM-DD'` 문자열이다. 오늘 날짜는 `localToday()`로 얻는다.

## 1. 결제 내용 입력 → 분석

```ts
const result = parsePayment(pastedText);

if (!result.ok) {
  // 저장하지 않는다. 수동 입력 화면으로 보내고 result.partial로 칸을 미리 채운다.
  // result.reason: 'empty' | 'cancelled' | 'no_amount' | 'no_date' | 'no_merchant'
  // 'cancelled'는 취소·거절·실패·환불·결제 예정 안내처럼 돈이 나가지 않은 문자다. 수동 입력으로 넘기지 말고 안내만 한다.
}
```

성공하면 `result.payment`를 확인 화면에 보여 준다.

| 값 | 쓰임 |
|---|---|
| `result.maskedText` | 마스킹 결과 미리보기. 저장하지 않는다 |
| `result.payment` | `name`, `amount`, `currency`, `paidOn`, `cardLast4`, `cycle`, `category`. 사용자가 고칠 수 있는 값 |
| `result.confidence` | `'low'`면 확인이 필요하다는 표시를 한다 |
| `result.warnings` | 아래 표 |

| 경고 | 화면 처리 |
|---|---|
| `unknown_merchant` | 서비스명 칸을 강조한다. 추정한 이름이라 틀릴 수 있다 |
| `aggregator` | Apple·Google 결제다. 실제 서비스명(예: iCloud+)을 입력받아 `payment.name`에 넣는다 |
| `multiple_amounts` | 금액 칸을 강조한다 |
| `multiple_dates` | 결제일 칸을 강조한다 |

사용자가 고칠 수 있는 값은 `name`, `amount`, `currency`, `paidOn`, `cycle`, `category`다. `merchantKey`와 `merchant`는 고치지 않는다. 다음 달 결제를 같은 구독에 묶는 데 쓰인다.

## 2. 확인 → 저장

```ts
const { data, error } = await supabase.rpc(
  'register_payment',
  toRegisterPaymentArgs(payment, { subscribe: true }),
);
// data: { payment_id, subscription_id, duplicate }
```

- `subscribe: true`: 구독으로 등록한다. 확인 화면의 "구독으로 등록" 스위치 값이다. 사전에 있는 서비스는 켠 상태를, 그 외는 끈 상태를 기본으로 권한다.
- `subscribe: false`: 결제 기록만 남긴다. 같은 가맹점 결제가 쌓이면 4번의 후보로 올라온다.
- `data.subscription_id`가 null이면 구독에 연결되지 않은 결제다 (구독으로 등록하지 않았거나, 해지한 구독이거나, 구독과 통화가 다른 경우).
- `data.duplicate`가 true면 이미 등록한 결제다. "이미 등록된 결제입니다"라고 알린다.
- 수동 입력 화면에서 저장할 때는 `{ subscribe, source: 'manual' }`을 넘긴다. 이때 `merchantKey`는 `merchantKeyOf(null, name, amount)`로 만든다.

## 3. 구독 목록과 D-day

```ts
const { data: subscriptions } = await supabase
  .from('subscriptions')
  .select('*')
  .eq('status', 'active');

const today = localToday();
const rows = subscriptions.map((sub) => ({
  ...sub,
  nextBillingOn: nextBillingDate(sub.anchor_date, sub.billing_cycle, today, sub.started_on),
  dDay: dDay(sub.anchor_date, sub.billing_cycle, today, sub.started_on), // 오늘이 결제일이면 0, 오늘 이미 결제했으면 다음 회차
}));
rows.sort((a, b) => a.dDay - b.dDay);
```

다음 결제일은 DB에 없다. 항상 이 함수로 계산한다. 네 번째 인자 `started_on`을 빼면 31일 결제 구독의 날짜가 2월 이후 28일로 밀린다.

수정, 해지, 삭제는 테이블을 직접 다룬다.

```ts
await supabase.from('subscriptions').update({ name: 'iCloud+ 50GB' }).eq('id', id);
await supabase.from('subscriptions').update({ status: 'cancelled' }).eq('id', id); // 해지: 기록은 남는다
await supabase.from('subscriptions').delete().eq('id', id); // 삭제: 결제 기록은 남고 연결만 끊긴다
```

### 나눠 내기와 절약 안내

`split_count`(기본 1, 1~20)는 함께 내는 사람 수다. `amount`에는 전체 금액을 저장하고, 화면에는 내 몫을 보여 준다. 리포트도 내 몫으로 계산하며, 사람 수를 바꾸면 지난 결제에도 같은 비율이 적용된다.

```ts
await supabase.from('subscriptions').update({ split_count: 4 }).eq('id', id);

const items = subscriptions.map((sub) => ({ ...sub, cycle: sub.billing_cycle, splitCount: sub.split_count }));
myShare(items[0]);      // 한 번 결제할 때 내 몫
yearlyCost(items[0]);   // 해지하면 1년에 아끼는 금액
monthlyTotals(items);   // 한 달 기준 통화별 합계. { KRW: 43900, USD: 27 }
findOverlaps(items);    // 같은 카테고리를 2개 이상 구독하는 경우. '기타'는 뺀다
priceIncrease(payments, id); // 직전 결제보다 5% 이상 올랐으면 { from, to, currency, paidOn }, 아니면 null
```

## 4. 결제일 알림

구독마다 `notify_days_before`(기본 1, 0이면 당일, null이면 끔)가 있다. 예약할 알림은 `upcomingReminders`로 구해서 `expo-notifications`로 예약한다.

```ts
const reminders = upcomingReminders(
  subscriptions.map((sub) => ({
    ...sub,
    anchor: sub.anchor_date,
    cycle: sub.billing_cycle,
    startedOn: sub.started_on,
    notifyDays: sub.notify_days_before,
  })),
  localToday(),
);
// [{ item, remindOn, billingOn }, ...] 가까운 순서. 구독마다 3회차, 전체 60개까지.
```

오늘 보낼 시각이 이미 지났으면 세 번째 인자로 `{ skipToday: true }`를 넘긴다. 여러 회차를 예약하므로 앱을 한동안 열지 않아도 알림이 이어진다. iOS는 앱마다 예약 알림을 64개까지만 보관한다.
Android 13부터는 알림 채널을 먼저 만들어야 권한 창이 뜬다 (`mobile/src/lib/notifications.ts`).

같은 형식의 값을 `paymentCalendar(items, today)`에 넘기면 이번 주부터 5주 동안의 결제일 달력을 얻는다.

설정 변경은 `update({ notify_days_before: 3 })`로 저장한다. 구독 목록이 바뀌면(등록, 수정, 해지) 예약을 지우고 다시 건다.

## 5. 구독 후보 (반복 결제 판단)

```ts
const { data: payments } = await supabase
  .from('payments')
  .select('*')
  .is('subscription_id', null);

const candidates = detectRecurring(payments);
// 각 후보: name, amount, currency, billing_cycle, anchor_date, count, confidence('high' | 'medium')
```

후보는 저장된 값이 아니라 그때그때 계산한 값이다.

```ts
// 구독 확정
await supabase.rpc('save_subscription', toSaveSubscriptionArgs(candidate, 'active'));
// 제외: 같은 가맹점이 다시 후보로 뜨지 않는다
await supabase.rpc('save_subscription', toSaveSubscriptionArgs(candidate, 'excluded'));

// 전에 해지한 구독이 다시 후보로 뜬 경우: 제외로 바꾸면 지난 지출이 리포트에서 빠진다. 결제만 그 구독에 연결한다
await supabase.from('payments').update({ subscription_id: cancelledId }).in('id', candidate.payment_ids).is('subscription_id', null);
```

확정 전에 사용자가 이름이나 카테고리를 고쳤다면 `{ ...candidate, name: '헬스장' }`처럼 바꿔서 넘긴다.

## 6. 지출 리포트

```ts
const [{ data: subscriptions }, { data: payments }] = await Promise.all([
  supabase.from('subscriptions').select('*'),
  supabase.from('payments').select('*').not('subscription_id', 'is', null),
]);

const report = buildReport(subscriptions, payments, { from: '2026-06', to: '2026-11' }, localToday());
```

| 값 | 차트 |
|---|---|
| `report.monthly` | 월별 막대. `[{ month: '2026-10', totals: { KRW: 17000 }, estimated: true }, ...]`. 지출이 없는 달도 들어 있다 |
| `report.services` | 서비스별. KRW 합계가 큰 순 |
| `report.categories` | 카테고리별 |
| `report.totals` | 기간 전체 합계 |

`totals`는 통화별 객체다. 원화와 달러를 더하지 않는다. 차트는 `totals.KRW`로 그리고 달러 합계는 따로 표시한다.
`estimated: true`인 달은 결제 기록 없이 구독 금액으로 추정한 값이 섞여 있다. "예상" 표시를 권한다.

## 7. AI 분석

```ts
const { data, error } = await supabase.functions.invoke('analyze-subscriptions', { method: 'POST' });
// data: { summary: string, suggestions: { title: string, detail: string }[] }  (제안은 최대 3개)
```

보낼 내용은 없다. 함수가 로그인한 사용자의 구독을 직접 읽는다. 실패하면 `error`가 `FunctionsHttpError`이고, `await error.context.json()`의 `code`로 이유를 알 수 있다.

| `code` | 상태 | 뜻 |
|---|---|---|
| `signed_out` | 401 | 로그인하지 않았다 |
| `empty` | 400 | 사용 중인 구독이 없다 |
| `limit` | 429 | 24시간에 5번을 다 썼다 |
| `busy` | 503 | Claude에 요청이 몰렸다 |
| `not_configured` | 503 | 서버에 API 키가 없다 |
| `failed` | 500, 502 | 그 밖의 실패 |

## 공유 메뉴로 받기

문자나 다른 앱에서 글을 골라 "공유"로 이 앱에 보내면 추가 화면이 열리고, 붙여넣은 문자처럼 분석한다. 저장할 때 `source`는 `'share'`다. Expo Go와 웹에서는 공유를 받을 수 없으므로 `npx expo run:android`나 `npx expo run:ios`로 만든 앱에서 확인한다.

## 오류 처리

`supabase` 호출이 돌려주는 `error.code`:

| 코드 | 뜻 | 화면 처리 |
|---|---|---|
| `42501` | 로그인하지 않았거나 권한이 없음 | 로그인 화면으로 |
| `23514` | 값이 규칙에 맞지 않음 (금액 0 이하, 카드 끝자리가 4자리 숫자가 아님, 이름이 비었거나 80자 초과, 이름에 숫자 8자리 이상) | 입력값을 확인하라고 알린다 |
| `23505` | 같은 가맹점 키의 구독이 이미 있음 (테이블에 직접 insert할 때) | `save_subscription`을 쓰면 생기지 않는다 |

## 서비스 사전

`SERVICES`를 가져다 수동 입력 화면의 서비스 선택 목록으로 쓸 수 있다. 각 항목은 `{ key, name, category, aliases }`다. 목록에서 고른 서비스로 저장할 때는 `serviceKey`와 `merchantKey`에 `key`를 넣는다.

서비스 로고는 `mobile/assets/logos/<서비스 키>.png`에 있다. 사전에 서비스를 추가하면 로고 파일을 넣고 `mobile/src/lib/logos.ts`에도 한 줄 적는다. 로고가 없으면 이름의 첫 글자가 나온다.

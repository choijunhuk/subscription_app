-- 권한(RLS)과 저장 함수 검증. 실행: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

-- 사용자 A로 로그인
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is(
  public.register_payment('netflix', '넷플릭스', 13500, '2026-10-25', p_card_last4 => '1234', p_subscribe => true,
    p_category => 'ott', p_service_key => 'netflix') ->> 'duplicate',
  'false', '구독으로 등록하면 결제가 새로 들어간다');
select is((select count(*) from public.subscriptions where merchant_key = 'netflix' and status = 'active'), 1::bigint,
  '구독이 하나 생긴다');
select is((select count(*) from public.payments p join public.subscriptions s on s.id = p.subscription_id), 1::bigint,
  '결제가 구독에 연결된다');

select is(
  public.register_payment('netflix', '넷플릭스', 13500, '2026-10-25', p_subscribe => true) ->> 'duplicate',
  'true', '같은 결제를 다시 넣으면 중복으로 알린다');
select is((select count(*) from public.payments), 1::bigint, '중복 결제는 행이 늘지 않는다');

select public.register_payment('netflix', '넷플릭스', 17000, '2026-11-25');
select results_eq(
  $$ select amount, anchor_date, started_on from public.subscriptions where merchant_key = 'netflix' $$,
  $$ values (17000::numeric(12, 2), '2026-11-25'::date, '2026-10-25'::date) $$,
  '더 최근 결제가 오면 금액과 결제일을 갱신한다');

select public.register_payment('netflix', '넷플릭스', 13500, '2026-09-25');
select results_eq(
  $$ select amount, anchor_date, started_on from public.subscriptions where merchant_key = 'netflix' $$,
  $$ values (17000::numeric(12, 2), '2026-11-25'::date, '2026-09-25'::date) $$,
  '더 옛 결제가 오면 시작일만 당긴다');

-- 사전에 없는 가맹점: 결제만 쌓다가 후보를 확정한다
select public.register_payment('동네헬스장', '동네헬스장', 55000, '2026-09-10');
select public.register_payment('동네헬스장', '동네헬스장', 55000, '2026-10-10');
select is((select count(*) from public.payments where merchant_key = '동네헬스장' and subscription_id is null), 2::bigint,
  '구독으로 등록하지 않은 결제는 묶이지 않은 채 남는다');

select is((public.save_subscription('동네헬스장', '헬스장', 55000, '2026-10-10')).started_on, '2026-09-10'::date,
  '후보를 확정하면 시작일이 가장 이른 결제일이 된다');
select is((select count(*) from public.payments where merchant_key = '동네헬스장' and subscription_id is not null), 2::bigint,
  '후보를 확정하면 기존 결제가 구독에 연결된다');

select public.save_subscription('편의점', '편의점', 4500, '2026-11-01', p_status => 'excluded');
select public.register_payment('편의점', '편의점', 4500, '2026-11-20');
select results_eq(
  $$ select status, anchor_date from public.subscriptions where merchant_key = '편의점' $$,
  $$ values ('excluded'::text, '2026-11-01'::date) $$,
  '제외한 가맹점은 결제가 와도 구독으로 되살아나지 않는다');

select throws_ok(
  $$ select public.register_payment('x', '1234567812345678', 1000, '2026-11-01') $$,
  '23514', null, '카드번호처럼 보이는 값은 저장을 막는다');

-- 해지한 구독을 옛 결제로 다시 등록해도 최신 금액과 사용자가 고친 이름은 남는다
select public.save_subscription('x', '내이름', 17000, '2026-11-01', p_status => 'cancelled');
select public.register_payment('x', 'X상점', 15000, '2026-10-01', p_subscribe => true, p_name => 'X상점');
select results_eq(
  $$ select name, amount, anchor_date, started_on, status from public.subscriptions where merchant_key = 'x' $$,
  $$ values ('내이름'::text, 17000::numeric(12, 2), '2026-11-01'::date, '2026-10-01'::date, 'active'::text) $$,
  '되살린 구독은 최신 금액과 이름을 유지한다');

select ok(not has_table_privilege('authenticated', 'public.payments', 'truncate'), 'truncate 권한이 없다 (payments)');
select ok(not has_table_privilege('authenticated', 'public.subscriptions', 'truncate'), 'truncate 권한이 없다 (subscriptions)');

-- 2차 리뷰에서 재현된 경우
select public.register_payment('필라테스', '필라테스', 55000, '2026-10-10');
select public.register_payment('필라테스', '필라테스', 60000, '2026-11-10');
select public.register_payment('필라테스', '필라테스', 55000, '2026-09-10', p_subscribe => true);
select results_eq(
  $$ select amount, anchor_date, started_on from public.subscriptions where merchant_key = '필라테스' $$,
  $$ values (60000::numeric(12, 2), '2026-11-10'::date, '2026-09-10'::date) $$,
  '옛 결제로 구독을 만들어도 금액과 결제일은 가장 최근 결제를 따른다');

select public.save_subscription('어학원', '영어학원', 300000, '2026-01-15', p_billing_cycle => 'yearly', p_category => 'education');
update public.subscriptions set status = 'cancelled' where merchant_key = '어학원';
select public.register_payment('어학원', '어학원', 300000, '2026-11-15', p_subscribe => true);
select results_eq(
  $$ select name, billing_cycle, category, status from public.subscriptions where merchant_key = '어학원' $$,
  $$ values ('영어학원'::text, 'yearly'::text, 'education'::text, 'active'::text) $$,
  '되살린 구독은 주기와 카테고리를 유지한다');

select public.register_payment('tving', '티빙', 7900, '2026-11-22', p_card_last4 => '1111', p_subscribe => true);
select public.register_payment('tving', '티빙', 5500, '2026-11-22', p_card_last4 => '2222');
select public.register_payment('tving', '티빙', 7900, '2026-11-22', p_card_last4 => '1111');
select results_eq(
  $$ select amount, card_last4 from public.subscriptions where merchant_key = 'tving' $$,
  $$ values (5500::numeric(12, 2), '2222'::text) $$,
  '중복 결제를 다시 넣어도 구독은 바뀌지 않는다');

-- 후속 과제: 해지한 구독, 통화가 다른 결제
select public.save_subscription('신문', '신문', 20000, '2026-09-20', p_status => 'cancelled');
select is(
  public.register_payment('신문', '신문', 20000, '2026-11-20') ->> 'subscription_id',
  null, '해지한 구독에는 새 결제를 연결하지 않는다');
select is((public.save_subscription('신문', '신문', 20000, '2026-11-20')).status, 'active',
  '후보로 다시 확정하면 구독이 되살아난다');

select public.register_payment('claude', 'Claude', 20, '2026-11-24', p_currency => 'USD', p_subscribe => true);
select public.register_payment('claude', 'Claude', 29000, '2026-11-25', p_currency => 'KRW');
select results_eq(
  $$ select s.amount, s.currency, (select count(*) from public.payments p where p.subscription_id = s.id)
       from public.subscriptions s where merchant_key = 'claude' $$,
  $$ values (20::numeric(12, 2), 'USD'::text, 1::bigint) $$,
  '통화가 다른 결제는 구독에 연결하지 않고 구독 통화도 바꾸지 않는다');

-- 후속 과제 리뷰에서 나온 경우
select is(
  public.register_payment('claude', 'Claude', 27500, '2026-11-26', p_currency => 'KRW', p_card_last4 => '9999',
    p_subscribe => true) ->> 'subscription_id',
  null, '구독으로 등록하겠다고 해도 통화가 다르면 연결하지 않는다');
select results_eq(
  $$ select amount, currency, anchor_date, started_on, card_last4 from public.subscriptions where merchant_key = 'claude' $$,
  $$ values (20::numeric(12, 2), 'USD'::text, '2026-11-24'::date, '2026-11-24'::date, null::text) $$,
  '연결하지 않은 결제는 구독을 바꾸지 않는다');

select public.save_subscription('혼합', '혼합', 10000, '2026-10-01', p_status => 'excluded');
select public.register_payment('혼합', '혼합', 10000, '2026-10-15');
select public.register_payment('혼합', '혼합', 20, '2026-11-20', p_currency => 'USD');
select public.register_payment('혼합', '혼합', 10000, '2026-11-15', p_subscribe => true);
select results_eq(
  $$ select s.status, s.currency, s.amount, s.anchor_date,
            (select count(*) from public.payments p where p.subscription_id = s.id and p.currency = 'KRW'),
            (select count(*) from public.payments p where p.subscription_id = s.id and p.currency <> 'KRW')
       from public.subscriptions s where merchant_key = '혼합' $$,
  $$ values ('active'::text, 'KRW'::text, 10000::numeric(12, 2), '2026-11-15'::date, 2::bigint, 0::bigint) $$,
  '제외했던 가맹점을 되살리면 통화가 다른 옛 결제는 연결이 풀린다');

-- 중복 결제의 반환값은 기존 결제의 실제 연결 상태다
select public.save_subscription('요가', '요가', 80000, '2026-09-05', p_status => 'cancelled');
select public.register_payment('요가', '요가', 80000, '2026-11-05');
update public.subscriptions set status = 'active' where merchant_key = '요가';
select is(
  public.register_payment('요가', '요가', 80000, '2026-11-05'),
  '{"payment_id": null, "subscription_id": null, "duplicate": true}'::jsonb,
  '중복 결제는 기존 결제가 연결되지 않았으면 subscription_id를 null로 돌려준다');

-- 사용자 B로 로그인
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';

select is((select count(*) from public.subscriptions), 0::bigint, 'B는 A의 구독을 볼 수 없다');
select is((select count(*) from public.payments), 0::bigint, 'B는 A의 결제를 볼 수 없다');

-- 권한이 없으면 오류 없이 0행만 바뀐다. 결과는 아래에서 관리자 권한으로 확인한다.
update public.subscriptions set name = '탈취';
delete from public.payments;

select throws_ok(
  $$ insert into public.subscriptions (user_id, merchant_key, name, amount, anchor_date, started_on)
     values ('00000000-0000-0000-0000-00000000000a', 'spoof', '위장', 1000, '2026-11-01', '2026-11-01') $$,
  '42501', null, 'B는 A의 이름으로 행을 넣을 수 없다');

select is(
  public.register_payment('netflix', '넷플릭스', 17000, '2026-11-25', p_subscribe => true) ->> 'duplicate',
  'false', 'B가 같은 서비스를 등록해도 A의 구독과 섞이지 않는다');

-- A의 구독 id를 알아내도 B의 결제를 거기에 연결할 수 없다
reset role;
select set_config('test.a_netflix',
  (select id::text from public.subscriptions
    where merchant_key = 'netflix' and user_id = '00000000-0000-0000-0000-00000000000a'), true);
select is((select count(*) from public.subscriptions where name = '탈취'), 0::bigint, 'B는 A의 구독을 고칠 수 없다');
select is((select count(*) from public.payments where user_id = '00000000-0000-0000-0000-00000000000a'), 21::bigint,
  'B는 A의 결제를 지울 수 없다');
set local role authenticated;
select throws_ok(
  $$ update public.payments set subscription_id = current_setting('test.a_netflix')::uuid $$,
  '23503', null, 'B의 결제를 A의 구독에 연결할 수 없다');

-- 해지한 구독을 다른 통화로 다시 결제하고 구독이 아니라고 답하면, 앱은 결제만 연결한다. 구독과 지난 결제는 그대로다.
update public.subscriptions set status = 'cancelled' where merchant_key = 'netflix';
select public.register_payment('netflix', '넷플릭스', 13, '2027-01-25', p_currency => 'USD');
select public.register_payment('netflix', '넷플릭스', 13, '2027-02-25', p_currency => 'USD');
update public.payments set subscription_id = (select id from public.subscriptions where merchant_key = 'netflix')
  where merchant_key = 'netflix' and subscription_id is null;
select results_eq(
  $$ select status, currency, amount::int from public.subscriptions where merchant_key = 'netflix' $$,
  $$ values ('cancelled'::text, 'KRW'::text, 17000) $$, '결제를 연결해도 해지한 구독은 바뀌지 않는다');
select results_eq(
  $$ select p.currency, count(*) from public.payments p join public.subscriptions s on s.id = p.subscription_id
      where s.merchant_key = 'netflix' group by 1 order by 1 $$,
  $$ values ('KRW'::text, 1::bigint), ('USD'::text, 2::bigint) $$, '지난 결제와 새 결제가 모두 구독에 연결돼 있다');

-- 나눠 내기: 기본은 혼자이고, 1명에서 20명까지만 받는다.
select is((select count(*) from public.subscriptions where split_count <> 1), 0::bigint, '나눠 내는 사람 수의 기본값은 1이다');
select lives_ok($$ update public.subscriptions set split_count = 4 $$, '나눠 내는 사람 수를 바꿀 수 있다');
select throws_ok($$ update public.subscriptions set split_count = 0 $$, '23514', null, '나눠 내는 사람 수는 1보다 작을 수 없다');

-- AI 분석은 하루에 5번까지. 기록을 지워서 제한을 피할 수 없다.
select is((select count(*) from generate_series(1, 5) where public.claim_ai_analysis()), 5::bigint, 'AI 분석을 하루에 5번 쓸 수 있다');
select is(public.claim_ai_analysis(), false, '여섯 번째 AI 분석은 막힌다');
select throws_ok($$ delete from public.ai_usage $$, '42501', null, 'AI 사용 기록을 지울 수 없다');
select throws_ok($$ update public.ai_usage set used_at = '2020-01-01' $$, '42501', null, 'AI 사용 기록을 고칠 수 없다');

-- 로그인하지 않은 사용자
set local role anon;
select throws_ok($$ select * from public.subscriptions $$, '42501', null, '로그인하지 않으면 구독을 읽을 수 없다');
select throws_ok(
  $$ select public.register_payment('netflix', '넷플릭스', 17000, '2026-11-25') $$,
  '42501', null, '로그인하지 않으면 저장 함수를 부를 수 없다');

select throws_ok($$ select public.claim_ai_analysis() $$, '42501', null, '로그인하지 않으면 AI 분석을 쓸 수 없다');

reset role;
select * from finish();
rollback;

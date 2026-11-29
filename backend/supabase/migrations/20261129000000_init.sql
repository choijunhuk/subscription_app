-- 구독 관리 앱 초기 스키마.
-- 저장하는 것은 분석 결과뿐이다. 결제 문자 원문, 카드번호, 승인번호를 담는 열은 없다.

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 같은 구독의 결제를 묶는 키. 사전 서비스는 서비스 키, 그 외는 정규화한 가맹점명.
  merchant_key text not null check (length(merchant_key) between 1 and 80 and merchant_key !~ '\d{8,}'),
  service_key text,
  name text not null check (length(name) between 1 and 80 and name !~ '\d{8,}'),
  category text not null default 'etc' check (length(category) between 1 and 30),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'KRW' check (currency ~ '^[A-Z]{3}$'),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  -- 가장 최근에 확인한 결제일. 다음 결제일은 이 날짜와 주기로 앱에서 계산한다.
  anchor_date date not null,
  -- 가장 이른 결제일. 리포트가 이 날짜 이전은 추정하지 않는다.
  started_on date not null,
  card_last4 text check (card_last4 ~ '^\d{4}$'),
  -- excluded: 후보에서 사용자가 제외한 가맹점. 다시 후보로 올리지 않으려고 남긴다.
  status text not null default 'active' check (status in ('active', 'excluded', 'cancelled')),
  -- 결제 며칠 전에 알릴지. null이면 알림을 끈다.
  notify_days_before smallint default 1 check (notify_days_before between 0 and 30),
  created_at timestamptz not null default now(),
  check (started_on <= anchor_date),
  unique (user_id, merchant_key),
  unique (id, user_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subscription_id uuid,
  merchant_key text not null check (length(merchant_key) between 1 and 80 and merchant_key !~ '\d{8,}'),
  merchant text not null check (length(merchant) between 1 and 80 and merchant !~ '\d{8,}'),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'KRW' check (currency ~ '^[A-Z]{3}$'),
  paid_on date not null,
  card_last4 text check (card_last4 ~ '^\d{4}$'),
  source text not null default 'paste' check (source in ('paste', 'manual', 'share')),
  created_at timestamptz not null default now(),
  -- 같은 문자를 두 번 붙여넣어도 한 번만 들어간다.
  unique (user_id, merchant_key, amount, currency, paid_on),
  -- user_id까지 함께 묶어서 다른 사용자의 구독에는 연결할 수 없다.
  foreign key (subscription_id, user_id) references public.subscriptions (id, user_id)
    on delete set null (subscription_id)
);

create index payments_subscription_id_idx on public.payments (subscription_id);
create index payments_user_paid_on_idx on public.payments (user_id, paid_on desc);

-- 권한: 로그인한 사용자가 자기 행만 다룬다.
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;

-- Supabase 기본 권한에는 truncate가 들어 있고 truncate는 RLS를 거치지 않는다. 전부 거둔 뒤 필요한 것만 준다.
revoke all on public.subscriptions, public.payments from anon, authenticated, public;
grant select, insert, update, delete on public.subscriptions, public.payments to authenticated;

create policy subscriptions_own on public.subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy payments_own on public.payments
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 구독을 만들거나 고치고, 같은 가맹점의 묶이지 않은 결제를 그 구독에 연결한다.
-- 후보 확정(active), 후보 제외(excluded), 수동 등록에 모두 쓴다.
create function public.save_subscription(
  p_merchant_key text,
  p_name text,
  p_amount numeric,
  p_anchor_date date,
  p_currency text default 'KRW',
  p_billing_cycle text default 'monthly',
  p_category text default 'etc',
  p_service_key text default null,
  p_card_last4 text default null,
  p_status text default 'active'
) returns public.subscriptions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sub public.subscriptions;
begin
  insert into public.subscriptions as s
    (merchant_key, name, amount, anchor_date, started_on, currency, billing_cycle, category, service_key, card_last4, status)
  values
    (p_merchant_key, p_name, p_amount, p_anchor_date, p_anchor_date, p_currency, p_billing_cycle, p_category, p_service_key, p_card_last4, p_status)
  on conflict (user_id, merchant_key) do update set
    name = excluded.name,
    -- 금액은 더 최근 결제일 때만 바꾼다. 옛 결제로 최신 금액을 덮어쓰지 않는다.
    amount = case when excluded.anchor_date >= s.anchor_date then excluded.amount else s.amount end,
    currency = case when excluded.anchor_date >= s.anchor_date then excluded.currency else s.currency end,
    billing_cycle = excluded.billing_cycle,
    category = excluded.category,
    service_key = excluded.service_key,
    card_last4 = coalesce(excluded.card_last4, s.card_last4),
    status = excluded.status,
    anchor_date = greatest(s.anchor_date, excluded.anchor_date),
    started_on = least(s.started_on, excluded.started_on)
  returning * into v_sub;

  -- 제외·해지 상태에서 되살린 구독이면 통화가 다른 옛 결제가 붙어 있을 수 있다. 연결을 푼다.
  update public.payments
     set subscription_id = null
   where subscription_id = v_sub.id
     and user_id = (select auth.uid())
     and v_sub.status <> 'excluded'
     and currency <> v_sub.currency;

  -- 통화가 같은 결제만 묶는다. 제외한 가맹점은 통화와 상관없이 전부 묶어서 후보에 다시 뜨지 않게 한다.
  update public.payments
     set subscription_id = v_sub.id
   where merchant_key = p_merchant_key
     and user_id = (select auth.uid())
     and subscription_id is null
     and (currency = v_sub.currency or v_sub.status = 'excluded');

  -- 방금 연결한 결제까지 포함해 시작일·최근 결제일·금액을 맞춘다.
  -- least/greatest는 null을 무시하므로 결제가 아직 없으면 값이 그대로 남는다.
  update public.subscriptions s set
    started_on = least(s.started_on, p.first_paid_on),
    anchor_date = greatest(s.anchor_date, p.last_paid_on),
    amount = case when p.last_paid_on > s.anchor_date then p.last_amount else s.amount end,
    currency = case when p.last_paid_on > s.anchor_date then p.last_currency else s.currency end
    from (
      select min(paid_on) as first_paid_on,
             max(paid_on) as last_paid_on,
             (array_agg(amount order by paid_on desc, created_at desc))[1] as last_amount,
             (array_agg(currency order by paid_on desc, created_at desc))[1] as last_currency
        from public.payments
       where subscription_id = v_sub.id
         and user_id = (select auth.uid())
    ) p
   where s.id = v_sub.id
     and s.user_id = (select auth.uid())
  returning s.* into v_sub;

  return v_sub;
end;
$$;

-- 결제 한 건을 등록한다. 같은 가맹점의 구독이 있으면 연결하고 결제일·금액을 최신으로 맞춘다.
-- p_subscribe가 true면 구독이 없을 때 새로 만든다 (제외·해지 상태였다면 다시 활성화한다).
-- 해지한 구독이나 통화가 다른 구독에는 연결하지 않는다. 그런 결제는 묶이지 않은 채 남아 후보로 다시 올라온다.
-- 반환: { payment_id, subscription_id, duplicate }. 이미 있던 결제면 payment_id는 null, duplicate는 true.
-- 구독에 연결하지 않았으면 subscription_id는 null이다.
create function public.register_payment(
  p_merchant_key text,
  p_merchant text,
  p_amount numeric,
  p_paid_on date,
  p_currency text default 'KRW',
  p_card_last4 text default null,
  p_source text default 'paste',
  p_subscribe boolean default false,
  p_name text default null,
  p_billing_cycle text default 'monthly',
  p_category text default 'etc',
  p_service_key text default null
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sub public.subscriptions;
  v_payment_id uuid;
  v_was_active boolean;
  v_link_id uuid;
begin
  select * into v_sub
    from public.subscriptions
   where merchant_key = p_merchant_key
     and user_id = (select auth.uid());
  v_was_active := v_sub.status = 'active' and v_sub.currency = p_currency;

  -- 활성 구독과 통화가 다른 결제는 구독으로 등록하겠다고 해도 구독을 바꾸지 않는다.
  if p_subscribe and (v_sub.id is null or v_sub.status <> 'active') then
    v_sub := public.save_subscription(
      -- 되살리는 구독이면 사용자가 정해 둔 이름·주기·카테고리를 유지한다.
      p_merchant_key, coalesce(v_sub.name, p_name, p_merchant), p_amount, p_paid_on,
      p_currency, coalesce(v_sub.billing_cycle, p_billing_cycle), coalesce(v_sub.category, p_category),
      coalesce(v_sub.service_key, p_service_key), p_card_last4, 'active'
    );
  end if;

  if v_sub.status = 'excluded' or (v_sub.status = 'active' and v_sub.currency = p_currency) then
    v_link_id := v_sub.id;
  end if;

  insert into public.payments (subscription_id, merchant_key, merchant, amount, currency, paid_on, card_last4, source)
  values (v_link_id, p_merchant_key, p_merchant, p_amount, p_currency, p_paid_on, p_card_last4, p_source)
  on conflict (user_id, merchant_key, amount, currency, paid_on) do nothing
  returning id into v_payment_id;

  -- 새로 들어간 결제일 때만 구독을 갱신한다. 중복 결제는 아무것도 바꾸지 않는다.
  if v_payment_id is not null and v_was_active then
    -- 더 최근 결제면 금액·결제일을 갱신하고, 더 옛 결제면 시작일만 당긴다.
    update public.subscriptions set
      amount = case when p_paid_on >= anchor_date then p_amount else amount end,
      currency = case when p_paid_on >= anchor_date then p_currency else currency end,
      card_last4 = case when p_paid_on >= anchor_date then coalesce(p_card_last4, card_last4) else card_last4 end,
      anchor_date = greatest(anchor_date, p_paid_on),
      started_on = least(started_on, p_paid_on)
    where id = v_sub.id
      and user_id = (select auth.uid());
  end if;

  return jsonb_build_object(
    'payment_id', v_payment_id,
    'subscription_id', v_link_id,
    'duplicate', v_payment_id is null
  );
end;
$$;

revoke execute on function public.save_subscription, public.register_payment from public, anon;
grant execute on function public.save_subscription, public.register_payment to authenticated;

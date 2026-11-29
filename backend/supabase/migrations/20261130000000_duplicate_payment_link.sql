-- register_payment: 중복 결제를 다시 넣었을 때 돌려주는 subscription_id를
-- 기존 결제 행의 실제 연결 상태와 맞춘다. 나머지 동작은 그대로다.
create or replace function public.register_payment(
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

  if v_payment_id is null then
    -- 이미 있던 결제다. 지금 계산한 값이 아니라 그 결제의 실제 연결 상태를 돌려준다.
    select subscription_id into v_link_id
      from public.payments
     where user_id = (select auth.uid())
       and merchant_key = p_merchant_key
       and amount = p_amount
       and currency = p_currency
       and paid_on = p_paid_on;
  end if;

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

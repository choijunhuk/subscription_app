-- 가족·친구와 나눠 내는 구독. amount는 결제된 전체 금액 그대로 두고, 화면과 리포트에서 사람 수로 나눈다.
alter table public.subscriptions
  add column split_count smallint not null default 1 check (split_count between 1 and 20);

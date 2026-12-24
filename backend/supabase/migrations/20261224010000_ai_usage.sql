-- AI 분석을 부른 기록. 한 사람이 하루에 부를 수 있는 횟수를 제한해 비용을 막는다. 분석 내용은 저장하지 않는다.
create table public.ai_usage (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  used_at timestamptz not null default now()
);

create index ai_usage_user_used_at_idx on public.ai_usage (user_id, used_at desc);

-- 자기 기록을 보고 더할 수만 있다. 고치거나 지우면 제한을 피할 수 있으므로 권한을 주지 않는다.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated, public;
grant select, insert on public.ai_usage to authenticated;

create policy ai_usage_select_own on public.ai_usage
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy ai_usage_insert_own on public.ai_usage
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- 오늘 더 쓸 수 있으면 한 번 쓴 것으로 적고 true를 돌려준다.
create function public.claim_ai_analysis() returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- 동시에 여러 번 눌러도 제한을 넘지 않도록 사용자마다 한 번에 하나씩 센다.
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || (select auth.uid())::text, 0));
  if (select count(*) from public.ai_usage
       where user_id = (select auth.uid()) and used_at > now() - interval '1 day') >= 5 then
    return false;
  end if;
  insert into public.ai_usage default values;
  return true;
end;
$$;

revoke execute on function public.claim_ai_analysis from public, anon;
grant execute on function public.claim_ai_analysis to authenticated;

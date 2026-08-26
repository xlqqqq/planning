-- 公开多用户版本：在 Supabase Dashboard → SQL Editor 中执行一次。
-- 每位已登录用户在表中只有一行自己的完整计划数据。

create table if not exists public.plan_user_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- 兼容已经创建过表的线上项目：用于多设备保存时的版本冲突保护。
alter table public.plan_user_states
add column if not exists version bigint not null default 0;

alter table public.plan_user_states enable row level security;

create or replace function public.set_plan_user_states_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists plan_user_states_updated_at on public.plan_user_states;
create trigger plan_user_states_updated_at
before update on public.plan_user_states
for each row execute function public.set_plan_user_states_updated_at();

-- 即使未来改为浏览器直连数据库，用户也只能操作自己的那一行。
grant select, insert, update on public.plan_user_states to authenticated;

drop policy if exists "Users can read their own plan" on public.plan_user_states;
create policy "Users can read their own plan"
on public.plan_user_states for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own plan" on public.plan_user_states;
create policy "Users can create their own plan"
on public.plan_user_states for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own plan" on public.plan_user_states;
create policy "Users can update their own plan"
on public.plan_user_states for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- It creates the two tables, a private bucket for pictures, and rules so that
-- only you (when signed in) can read or change your data.

create table if not exists public.projects (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  description text not null default '',
  emoji       text not null default '📁',
  created_at  timestamptz not null default now()
);

create table if not exists public.tasks (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  title       text not null,
  description text not null default '',
  status      text not null default 'backlog',
  project_id  text references public.projects(id) on delete set null,
  priority    text not null default 'none',
  effort      text,
  ai_guess    jsonb,
  due_date    date,
  tags        jsonb not null default '[]',
  stakeholders jsonb not null default '[]',
  links       jsonb not null default '[]',
  images      jsonb not null default '[]',
  checklist   jsonb not null default '[]',
  comments    jsonb not null default '[]',
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Columns added after the first version. Safe to run again; does nothing if they already exist.
alter table public.projects add column if not exists emoji text not null default '📁';
alter table public.tasks add column if not exists stakeholders jsonb not null default '[]';
alter table public.tasks add column if not exists comments jsonb not null default '[]';
alter table public.tasks add column if not exists effort text;
alter table public.tasks add column if not exists ai_guess jsonb;

create index if not exists tasks_user_idx on public.tasks (user_id);
create index if not exists projects_user_idx on public.projects (user_id);
create index if not exists tasks_project_idx on public.tasks (project_id);

-- Let signed-in users reach the tables at all (newer Supabase projects don't do this automatically).
-- The Row Level Security rules below then limit each person to their own rows.
grant select, insert, update, delete on public.projects, public.tasks to authenticated;
revoke all on public.projects, public.tasks from anon;

-- Row Level Security: every row is tagged with its owner, and only the owner can see it.
alter table public.projects enable row level security;
alter table public.tasks enable row level security;

drop policy if exists "own projects" on public.projects;
create policy "own projects" on public.projects
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Private picture storage. Files are kept in a folder named after your user id.
insert into storage.buckets (id, name, public)
values ('task-images', 'task-images', false)
on conflict (id) do nothing;

drop policy if exists "own images read" on storage.objects;
create policy "own images read" on storage.objects for select to authenticated
  using (bucket_id = 'task-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "own images write" on storage.objects;
create policy "own images write" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "own images delete" on storage.objects;
create policy "own images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'task-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Newer Supabase projects include a helper that switches on RLS for new tables automatically.
-- It's only meant to run behind the scenes, so stop it being callable from the public API.
do $$ begin
  if exists (select 1 from pg_proc where proname = 'rls_auto_enable' and pronamespace = 'public'::regnamespace) then
    revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
  end if;
end $$;

-- Optional AI effort/priority guesses: a rate-limit log and its helper.
-- 2. A log of AI calls, used only to enforce rate limits. One small row per call.
--    Row Level Security is on with no rules, so the app itself can't read or change it.
--    Only the server-side estimate function can, through the helper below.
create table if not exists public.ai_estimate_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ai_estimate_log_user_time_idx on public.ai_estimate_log (user_id, created_at);
create index if not exists ai_estimate_log_time_idx on public.ai_estimate_log (created_at);
alter table public.ai_estimate_log enable row level security;
revoke all on public.ai_estimate_log from anon, authenticated;

-- 3. "May this person make another AI call right now?" Answers 'ok' (and records the call),
--    or names the limit that was hit: 'minute', 'day' or 'global'.
create or replace function public.take_ai_estimate_slot(p_user uuid, per_minute int, per_day int, global_per_day int)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  -- One check at a time per person, so two quick saves can't both sneak under the limit.
  perform pg_advisory_xact_lock(hashtext('ai_estimate:' || p_user::text));
  delete from ai_estimate_log where created_at < now() - interval '2 days';
  select count(*) into n from ai_estimate_log where user_id = p_user and created_at > now() - interval '1 minute';
  if n >= per_minute then return 'minute'; end if;
  select count(*) into n from ai_estimate_log where user_id = p_user and created_at > now() - interval '1 day';
  if n >= per_day then return 'day'; end if;
  select count(*) into n from ai_estimate_log where created_at > now() - interval '1 day';
  if n >= global_per_day then return 'global'; end if;
  insert into ai_estimate_log (user_id) values (p_user);
  return 'ok';
end $$;

-- Only the server (service role) may call it, never the browser.
revoke all on function public.take_ai_estimate_slot(uuid, int, int, int) from public, anon, authenticated;
grant execute on function public.take_ai_estimate_slot(uuid, int, int, int) to service_role;

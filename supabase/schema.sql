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

-- Time tracking (same as migrations/004_time_tracking.sql).
alter table public.tasks add column if not exists time_code_ids jsonb not null default '[]';
alter table public.projects add column if not exists time_code_ids jsonb not null default '[]';

create table if not exists public.time_codes (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  nickname    text not null default '',
  time_code   text not null default '',
  application text not null default '',
  project     text not null default '',
  activity    text not null default '',
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.time_entries (
  id           text primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  date         date not null,
  minutes      integer not null check (minutes > 0),
  time_code_id text references public.time_codes(id) on delete set null,
  task_id      text references public.tasks(id) on delete set null,
  note         text not null default '',
  created_at   timestamptz not null default now()
);

create index if not exists time_codes_user_idx on public.time_codes (user_id);
create index if not exists time_entries_user_date_idx on public.time_entries (user_id, date);
create index if not exists time_entries_task_idx on public.time_entries (task_id);
create index if not exists time_entries_code_idx on public.time_entries (time_code_id);

grant select, insert, update, delete on public.time_codes, public.time_entries to authenticated;
revoke all on public.time_codes, public.time_entries from anon;

alter table public.time_codes enable row level security;
alter table public.time_entries enable row level security;

drop policy if exists "own time codes" on public.time_codes;
create policy "own time codes" on public.time_codes
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own time entries" on public.time_entries;
create policy "own time entries" on public.time_entries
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

-- Sidebar groups, pins and order (same as migrations/005_project_groups.sql).
create table if not exists public.project_groups (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null default '',
  position    double precision not null default 0,
  collapsed   boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.projects add column if not exists group_id text references public.project_groups(id) on delete set null;
alter table public.projects add column if not exists pinned boolean not null default false;
alter table public.projects add column if not exists position double precision not null default 0;

create index if not exists project_groups_user_idx on public.project_groups (user_id);
create index if not exists projects_group_idx on public.projects (group_id);

grant select, insert, update, delete on public.project_groups to authenticated;
revoke all on public.project_groups from anon;

alter table public.project_groups enable row level security;

drop policy if exists "own project groups" on public.project_groups;
create policy "own project groups" on public.project_groups
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

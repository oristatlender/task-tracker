-- Update for existing databases: adds time tracking.
--   * time_codes:   your list of timesheet codes (time code, application, project, activity)
--   * time_entries: blocks of time you log ("1 hour on this task on Tuesday")
--   * a list of time codes on each task, and default codes on each project
-- Safe to run more than once. Nothing existing is changed or deleted.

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

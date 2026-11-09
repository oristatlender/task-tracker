-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- It creates the two tables, a private bucket for pictures, and rules so that
-- only you (when signed in) can read or change your data.

create table if not exists public.projects (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  name        text not null,
  description text not null default '',
  color       text not null default '#64748b',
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
  due_date    date,
  tags        jsonb not null default '[]',
  links       jsonb not null default '[]',
  images      jsonb not null default '[]',
  checklist   jsonb not null default '[]',
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists tasks_user_idx on public.tasks (user_id);
create index if not exists projects_user_idx on public.projects (user_id);

-- Row Level Security: every row is tagged with its owner, and only the owner can see it.
alter table public.projects enable row level security;
alter table public.tasks enable row level security;

drop policy if exists "own projects" on public.projects;
create policy "own projects" on public.projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Private picture storage. Files are kept in a folder named after your user id.
insert into storage.buckets (id, name, public)
values ('task-images', 'task-images', false)
on conflict (id) do nothing;

drop policy if exists "own images read" on storage.objects;
create policy "own images read" on storage.objects for select
  using (bucket_id = 'task-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "own images write" on storage.objects;
create policy "own images write" on storage.objects for insert
  with check (bucket_id = 'task-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "own images delete" on storage.objects;
create policy "own images delete" on storage.objects for delete
  using (bucket_id = 'task-images' and (storage.foldername(name))[1] = auth.uid()::text);

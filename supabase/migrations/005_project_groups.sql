-- Update for existing databases: lets you organize the sidebar.
--   * project_groups: your named groups (e.g. "Admin & growth"), in the order you drag them
--   * on each project: which group it's in, whether it's pinned, and its spot in the list
-- Safe to run more than once. Nothing existing is changed or deleted.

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

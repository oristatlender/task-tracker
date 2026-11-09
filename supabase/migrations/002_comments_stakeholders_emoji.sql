-- Update for existing databases: adds comments, stakeholders and project emoji.
-- Safe to run more than once. Nothing is deleted.
alter table public.projects add column if not exists emoji text not null default '📁';
alter table public.tasks add column if not exists stakeholders jsonb not null default '[]';
alter table public.tasks add column if not exists comments jsonb not null default '[]';

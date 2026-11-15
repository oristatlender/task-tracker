-- Update for existing databases: adds an effort size (XS, S, M, L, XL) to each task.
-- Used by the Start Here feature. Safe to run more than once. Nothing is deleted.
alter table public.tasks add column if not exists effort text;

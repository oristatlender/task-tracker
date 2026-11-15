-- Update for existing databases: adds AI effort/priority guesses. Safe to run more than once. Nothing is deleted.

-- 1. A spot on each task for Claude's guess (and a fingerprint of the text it was guessing from).
alter table public.tasks add column if not exists ai_guess jsonb;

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

-- =====================================================================
-- My Journal — Supabase setup.   Run PART 1 now.  Run PART 2 later (phone alerts).
-- Supabase dashboard -> SQL Editor -> New query -> paste -> Run.
-- It is safe to run Part 1 more than once.
-- =====================================================================

-- ---------------------------- PART 1 ---------------------------------

-- 1) One private journal per person
create table if not exists public.journals (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- keep updated_at honest (set by the server, not the phone)
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists journals_touch on public.journals;
create trigger journals_touch before update on public.journals
  for each row execute function public.touch_updated_at();

-- 2) RLS = "Row Level Security": the database itself only lets a person
--    see and change THEIR OWN rows. Turn it on, then add the rules.
alter table public.journals enable row level security;
revoke all on public.journals from anon;

drop policy if exists "own journal: read"   on public.journals;
drop policy if exists "own journal: add"    on public.journals;
drop policy if exists "own journal: change" on public.journals;
drop policy if exists "own journal: remove" on public.journals;
create policy "own journal: read"   on public.journals for select to authenticated using ((select auth.uid()) = user_id);
create policy "own journal: add"    on public.journals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own journal: change" on public.journals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own journal: remove" on public.journals for delete to authenticated using ((select auth.uid()) = user_id);

-- 3) Phones that should receive alerts (one row per phone)
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  tz         text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
drop policy if exists "own phones: read"   on public.push_subscriptions;
drop policy if exists "own phones: remove" on public.push_subscriptions;
create policy "own phones: read"   on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "own phones: remove" on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);
-- (adding a phone goes through the safe function below)

create or replace function public.register_push(p_endpoint text, p_p256dh text, p_auth text, p_tz text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, tz)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(nullif(p_tz,''),'UTC'))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
        tz = excluded.tz, updated_at = now();
end $$;
revoke all on function public.register_push(text,text,text,text) from public, anon;
grant execute on function public.register_push(text,text,text,text) to authenticated;

-- 4) Log of alerts already sent (stops duplicates). Only the server touches it.
create table if not exists public.push_sent (
  key     text primary key,
  sent_at timestamptz not null default now()
);
alter table public.push_sent enable row level security;      -- no policies = nobody but the server
revoke all on public.push_sent from anon, authenticated;

-- 5) "Delete my account" button
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();   -- journal + phones are removed automatically
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 6) PERMISSIONS for the Data API.
--    Supabase now requires explicit "grants" on new tables (a table can exist and still be refused).
--    RLS (above) still decides WHICH rows each person can touch.
grant select, insert, update, delete on public.journals          to authenticated;
grant select, delete                 on public.push_subscriptions to authenticated;
grant all on public.journals, public.push_subscriptions, public.push_sent to service_role;
grant execute on function public.register_push(text,text,text,text) to authenticated, service_role;
grant execute on function public.delete_my_account()                to authenticated, service_role;

-- ---------------------------- PART 2 ---------------------------------
-- Run this AFTER you have deployed the push-cron function (guide, Part 6).
-- First turn on the extensions: Database -> Extensions -> pg_cron and pg_net.
-- Replace YOUR-PROJECT-REF and YOUR_CRON_SECRET, then run ONLY these lines.
--
-- select cron.schedule('journal-push', '* * * * *', $$
--   select net.http_post(
--     url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/push-cron',
--     headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','YOUR_CRON_SECRET'),
--     body := '{}'::jsonb
--   );
-- $$);
--
-- select cron.schedule('journal-push-cleanup', '15 3 * * *', $$
--   delete from public.push_sent where sent_at < now() - interval '3 days';
-- $$);
--
-- To stop the alerts later:   select cron.unschedule('journal-push');

-- ---------------------------- CHECKS ---------------------------------
-- RLS switched on for all three tables? (rowsecurity should say true)
-- select tablename, rowsecurity from pg_tables where schemaname='public' and tablename in ('journals','push_subscriptions','push_sent');
-- Permissions present? (journals should list SELECT, INSERT, UPDATE, DELETE for authenticated)
-- select grantee, table_name, privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('authenticated','service_role') order by 2,1,3;
-- Policies present?
-- select tablename, policyname, cmd from pg_policies where schemaname='public' order by 1,2;

-- My Journal — owner's queries.  Supabase -> SQL Editor -> New query -> paste ONE query -> Run.
-- After running, the results table has a "Download CSV" button.
-- Please only look at someone's journal when they ask you for help — it is private to them.

-- 1) Everyone who signed up
select u.raw_user_meta_data->>'name'            as name,
       u.email,
       u.email_confirmed_at is not null         as email_confirmed,
       u.created_at                             as signed_up,
       u.last_sign_in_at                        as last_sign_in,
       j.updated_at                             as journal_last_saved,
       pg_size_pretty(pg_column_size(j.data))   as journal_size,
       j.data->>'schema'                        as data_version
from auth.users u left join public.journals j on j.user_id = u.id
order by u.created_at desc;

-- 2) Counts
select count(*) as accounts,
       count(*) filter (where email_confirmed_at is not null) as confirmed,
       count(*) filter (where last_sign_in_at > now() - interval '7 days') as active_last_7_days
from auth.users;

-- 3) Phones registered for alerts
select u.email, p.tz, p.created_at, left(p.endpoint, 40) || '…' as phone
from public.push_subscriptions p join auth.users u on u.id = p.user_id order by p.created_at desc;

-- 4) Database space used
select pg_size_pretty(pg_database_size(current_database())) as database_size;

-- =====================================================================
-- ONE PERSON'S DATA.  Replace person@example.com in each query you run.
-- =====================================================================

-- 5) The whole journal as one JSON document (copy it, or download)
select jsonb_pretty(j.data) as journal
from public.journals j join auth.users u on u.id = j.user_id where u.email = 'person@example.com';

-- 6) LISTS (one row per entry): swap the word after  data->  for the module you want:
--    expenses (money) · food · weights · subs (subscriptions) · chores · habits (routines) · goals
select e.value->>'date'   as date,
       e.value->>'type'   as type,
       e.value->>'amount' as amount,
       e.value->>'label'  as what,
       e.value->>'cat'    as category
from public.journals j
join auth.users u on u.id = j.user_id
cross join lateral jsonb_array_elements(j.data->'expenses') e(value)
where u.email = 'person@example.com'
order by 1;

-- 7) DAY-BY-DAY modules (one row per date): water · moods · sleep · grat (gratitude) · notes · hlog (routines ticked) · symptoms
select d.key as date, d.value as entry
from public.journals j
join auth.users u on u.id = j.user_id
cross join lateral jsonb_each(j.data->'sleep') d(key, value)
where u.email = 'person@example.com'
order by 1;

-- 8) Food, with nutrients
select f.value->>'date' as date, f.value->>'meal' as meal, f.value->>'name' as item,
       f.value->>'kcal' as kcal, f.value->>'p' as protein_g, f.value->>'c' as carbs_g, f.value->>'f' as fat_g, f.value->>'s' as sugar_g
from public.journals j join auth.users u on u.id = j.user_id
cross join lateral jsonb_array_elements(j.data->'food') f(value)
where u.email = 'person@example.com' order by 1, 2;

-- 9) Goals
select g.value->>'title' as goal, g.value->>'type' as type, g.value->>'target' as target,
       g.value->>'start' as start, g.value->>'end' as ends, g.value->>'done' as done
from public.journals j join auth.users u on u.id = j.user_id
cross join lateral jsonb_array_elements(j.data->'goals') g(value)
where u.email = 'person@example.com';

-- 10) Remove one person (only when they ask you to). Their journal and phones go too.
-- delete from auth.users where email = 'person@example.com';

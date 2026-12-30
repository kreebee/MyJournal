-- My Journal — FIX for "Couldn't save your latest changes / permission denied".
-- Supabase now needs explicit permissions on new tables. Run this ONCE:
-- Supabase -> SQL Editor -> New query -> paste everything -> Run.  It is safe to run again.

grant select, insert, update, delete on public.journals          to authenticated;
grant select, delete                 on public.push_subscriptions to authenticated;
grant all on public.journals, public.push_subscriptions, public.push_sent to service_role;
grant execute on function public.register_push(text,text,text,text) to authenticated, service_role;
grant execute on function public.delete_my_account()                to authenticated, service_role;

-- Check: you should see SELECT, INSERT, UPDATE and DELETE next to "authenticated" for journals.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('authenticated','service_role')
order by table_name, grantee, privilege_type;

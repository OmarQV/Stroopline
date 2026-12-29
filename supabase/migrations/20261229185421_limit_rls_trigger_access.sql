-- This dashboard option creates an event trigger owned by postgres.
-- Keep automatic RLS active, without granting an RPC to either client role.
do $$
begin
  if exists (
    select 1 from pg_event_trigger e
    join pg_proc p on p.oid = e.evtfoid
    where p.oid = to_regprocedure('public.rls_auto_enable()')
      and p.prorettype = 'event_trigger'::regtype and e.evtname = 'ensure_rls'
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;

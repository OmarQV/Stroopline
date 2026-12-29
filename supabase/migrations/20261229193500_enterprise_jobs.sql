-- Cron uses a different credential from the operator's private Telegram bot.
create table stroopline.worker (
 id boolean primary key default true check(id),
 token text not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')
);
alter table stroopline.worker enable row level security;
revoke all on stroopline.worker from public,anon,authenticated;
grant select on stroopline.worker to service_role;
insert into stroopline.worker default values;

create function public.sl_work(secret text, op text, job uuid, value text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare tenant uuid; jobs jsonb; deliveries jsonb;
begin
 if not exists(select from stroopline.worker where token=secret) then return null; end if;
 if op='claim' then
  with w as (
    update stroopline.watch set checked_at=now()
     where id in (select id from stroopline.watch where (checked_at is null or checked_at<now()-interval '50 seconds')
      and org in (select id from stroopline.orgs where active)
      order by checked_at nulls first limit 8 for update skip locked)
     returning id,address,cursor_value::text as cursor
  ) select jsonb_agg(w) into jobs from w;
  with e as (
   update stroopline.events set attempts=attempts+1,due=case when attempts<4 then now()+interval '2 minutes'*(attempts+1) end
    where id in (select id from stroopline.events where due<=now() and org in (select id from stroopline.orgs where active)
      order by due limit 8 for update skip locked)
   returning id,org,kind,resource,created_at
  ) select jsonb_agg(e) into deliveries from e;
  return jsonb_build_object('jobs',coalesce(jobs,'[]'::jsonb),'events',coalesce(deliveries,'[]'::jsonb));
 elsif op='advance' then
  update stroopline.watch set cursor_value=value::numeric where id=job and cursor_value<value::numeric returning org into tenant;
  if found then perform public.sl_event(tenant,'payment.activity',job); end if;
 elsif op='sent' then
  update stroopline.events set delivered_at=now(),due=null where id=job;
 end if;
 return '{}';
end $$;
revoke execute on function public.sl_work from public,anon,authenticated;
grant execute on function public.sl_work to service_role;

-- Private pilot. Auth users and server keys enter only via the Edge Function.
create schema stroopline;
revoke all on schema stroopline from public,anon,authenticated;
grant usage on schema stroopline to service_role;

create table stroopline.orgs (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 1 and 64),
 active boolean not null default true,
 plan text not null default 'pilot' check(plan='pilot'),
 monthly_limit integer not null default 10000 check(monthly_limit between 100 and 1000000)
);
create table stroopline.members (
 user_id uuid primary key references auth.users on delete cascade,
 org uuid not null references stroopline.orgs on delete cascade,
 role text not null check(role in ('owner','analyst','viewer'))
);
create index on stroopline.members(org);
create table stroopline.keys (
 id uuid primary key default gen_random_uuid(),
 org uuid not null references stroopline.orgs on delete cascade,
 digest text not null unique check(digest ~ '^[0-9a-f]{64}$'),
 role text not null check(role in ('viewer','analyst')),
 label text not null check(length(label) between 1 and 48),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '90 days',
 revoked_at timestamptz
);
create index on stroopline.keys(org);
create table stroopline.cases (
 id uuid primary key default gen_random_uuid(),
 org uuid not null references stroopline.orgs on delete cascade,
 hash text not null check(hash ~ '^[0-9a-f]{64}$'),
 network text not null check(network in ('mainnet','testnet')),
 evidence jsonb not null check(octet_length(evidence::text)<=524288),
 created_at timestamptz not null default now(),
 unique(org,hash),unique(org,id)
);
create table stroopline.receipts(
 org uuid not null, case_id uuid not null, operation text not null, receipt jsonb not null,
 foreign key(org,case_id) references stroopline.cases(org,id) on delete cascade,
 primary key(org,case_id,operation)
);
create table stroopline.audit (
 id bigint generated always as identity primary key,
 org uuid not null references stroopline.orgs on delete cascade,
 actor uuid not null, route text not null, resource uuid, allowed boolean not null,
 created_at timestamptz not null default clock_timestamp()
);
create index on stroopline.audit(org,created_at desc);
create table stroopline.watch (
 id uuid primary key default gen_random_uuid(),
 org uuid not null references stroopline.orgs on delete cascade,
 address text not null check(address ~ '^G[A-Z2-7]{55}$'),
 cursor_value numeric(30,0) not null, checked_at timestamptz, unique(org,address)
);
create table stroopline.events (
 id uuid primary key default gen_random_uuid(), org uuid not null references stroopline.orgs on delete cascade,
 kind text not null, resource uuid not null, created_at timestamptz not null default now(),
 attempts int not null default 0, due timestamptz, delivered_at timestamptz
);
create index on stroopline.events(org,created_at desc);
create index on stroopline.events(due) where due is not null;
create table stroopline.subscriptions(
 org uuid primary key references stroopline.orgs on delete cascade,
 enabled boolean not null default false
);
do $$
declare t text;
begin
 foreach t in array array['orgs','members','keys','cases','receipts','audit','watch','events','subscriptions'] loop
  execute format('alter table stroopline.%I enable row level security',t);
  execute format('revoke all on stroopline.%I from public,anon,authenticated',t);
 end loop;
end $$;
grant select on all tables in schema stroopline to service_role;
grant insert on stroopline.audit,stroopline.keys,stroopline.cases,stroopline.receipts,stroopline.watch,stroopline.events,stroopline.subscriptions to service_role;
grant update(revoked_at) on stroopline.keys to service_role;
grant update(cursor_value,checked_at),delete on stroopline.watch to service_role;
grant update(attempts,due,delivered_at) on stroopline.events to service_role;
grant update(enabled) on stroopline.subscriptions to service_role;

-- One membership per authenticated user. No browser role can invoke these functions.
create function public.sl_access(uid uuid, fingerprint text, action text, target uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare tenant uuid; actor_id uuid; tier text; company stroopline.orgs; permitted boolean; used int; recent int;
begin
 if uid is not null and fingerprint is null then
   select org,user_id,role into tenant,actor_id,tier from stroopline.members where user_id=uid;
 elsif uid is null then
   select org,id,role into tenant,actor_id,tier from stroopline.keys where digest=fingerprint and revoked_at is null and expires_at>now();
 end if;
 if tenant is null then return '{"error":401}'; end if;
 perform pg_advisory_xact_lock(hashtextextended(tenant::text,0));
 select * into company from stroopline.orgs where id=tenant and active;
 if not found then return '{"error":403}'; end if;
 select count(*) filter(where created_at >= date_trunc('month',now())),
        count(*) filter(where created_at > now()-interval '1 minute')
 into used,recent from stroopline.audit where org=tenant and created_at>=least(date_trunc('month',now()),now()-interval '1 minute');
 if recent>=60 or used>=company.monthly_limit then return '{"error":429}'; end if;
 if action='POST trace' and (select count(*) from stroopline.audit where org=tenant and route=action and created_at>now()-interval '1 minute')>=5 then return '{"error":429}'; end if;
 permitted:= tier='owner' or action in ('GET usage','GET cases','GET case','GET timeline','GET recovery','GET reports','POST verify','GET watch','GET events')
  or (tier='analyst' and action in ('POST trace','POST cases','POST recovery','POST watch','DELETE watch','POST tickets'));
 insert into stroopline.audit(org,actor,route,resource,allowed) values(tenant,actor_id,action,target,permitted);
 if not permitted then return '{"error":403}'; end if;
 return jsonb_build_object('org',tenant,'name',company.name,'role',tier,'plan',company.plan,'used',used+1,'limit',company.monthly_limit);
end $$;

create function public.sl_event(tenant uuid, event_type text, subject uuid)
returns void language sql security invoker set search_path='' as $$
 insert into stroopline.events(org,kind,resource,due) values(tenant,event_type,subject,
 case when exists(select 1 from stroopline.subscriptions where org=tenant and enabled) then now() end);
$$;

create function public.sl_data(tenant uuid, action text, target uuid, payload jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; rid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(tenant::text,0));
 perform 1 from stroopline.orgs where id=tenant and active;
 if not found then return null; end if;
 case action
 when 'GET audit' then
  select jsonb_agg(x) into result from (select created_at,route,resource,actor,allowed from stroopline.audit where org=tenant order by created_at desc limit 100) x;
 when 'GET keys' then
  select jsonb_agg(x) into result from (select id,role,label,created_at,expires_at,revoked_at from stroopline.keys where org=tenant order by created_at desc limit 100) x;
 when 'POST keys' then
  if (select count(*) from stroopline.keys where org=tenant and revoked_at is null and expires_at>now())>=10 then return '{"error":409}'; end if;
  insert into stroopline.keys(org,digest,role,label) values(tenant,payload->>'digest',payload->>'role',payload->>'label') returning id into rid;
  return jsonb_build_object('id',rid);
 when 'DELETE keys' then
  update stroopline.keys set revoked_at=now() where id=target and org=tenant and revoked_at is null returning id into rid;
  if rid is null then return null; end if;
  return '{"revoked":true}';
 when 'GET cases' then
  select jsonb_agg(x) into result from (select id,hash,network,created_at from stroopline.cases where org=tenant order by created_at desc) x;
 when 'GET case' then
  return (select jsonb_build_object('id',id,'file',evidence,'created_at',created_at,'receipts',
   coalesce((select jsonb_agg(receipt) from stroopline.receipts where org=tenant and case_id=target),'[]'::jsonb))
   from stroopline.cases where id=target and org=tenant);
 when 'POST cases' then
  select id into rid from stroopline.cases where org=tenant and hash=payload->>'hash';
  if rid is not null then return jsonb_build_object('id',rid,'created',false); end if;
  if (select count(*) from stroopline.cases where org=tenant)>=100 then return '{"error":409}'; end if;
  insert into stroopline.cases(org,hash,network,evidence) values(tenant,payload->>'hash',payload#>>'{case,network}',payload) returning id into rid;
  perform public.sl_event(tenant,'case.created',rid);
  return jsonb_build_object('id',rid,'created',true);
 when 'POST recovery' then
  if not exists(select from stroopline.cases where org=tenant and id=target) then return null; end if;
  insert into stroopline.receipts(org,case_id,operation,receipt) select tenant,target,item->>'operation',item from jsonb_array_elements(payload) item on conflict do nothing;
  if found then perform public.sl_event(tenant,'receipt.added',target); end if;
  return '{"recorded":true}';
 when 'GET watch' then
  select jsonb_agg(x) into result from (select id,address,checked_at from stroopline.watch where org=tenant) x;
 when 'POST watch' then
  if (select count(*) from stroopline.watch where org=tenant)>=5 then return '{"error":409}'; end if;
  insert into stroopline.watch(org,address,cursor_value) values(tenant,payload->>'address',(payload->>'cursor')::numeric) on conflict do nothing returning id into rid;
  if rid is null then return '{"error":409}'; end if;
  return jsonb_build_object('id',rid);
 when 'DELETE watch' then
  delete from stroopline.watch where org=tenant and id=target;
  if not found then return null; end if;
  return '{"removed":true}';
 when 'GET events' then
  select jsonb_agg(x) into result from (select id,kind,resource,created_at,attempts,delivered_at from stroopline.events where org=tenant order by created_at desc limit 100) x;
 when 'POST webhooks' then
  insert into stroopline.subscriptions(org,enabled) values(tenant,(payload->>'enabled')::boolean)
  on conflict(org) do update set enabled=excluded.enabled;
  if not (payload->>'enabled')::boolean then update stroopline.events set due=null where org=tenant and due is not null; end if;
  return payload;
 when 'GET webhooks' then
  return jsonb_build_object('enabled',exists(select from stroopline.subscriptions where org=tenant and enabled));
 else return null;
 end case;
 return coalesce(result,'[]'::jsonb);
end $$;

revoke execute on function public.sl_access,public.sl_data,public.sl_event from public,anon,authenticated;
grant execute on function public.sl_access,public.sl_data,public.sl_event to service_role;

-- One server-only row. The bot token and operator ID live in Edge Function Secrets.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create table public.stroopline_monitor (
  id smallint primary key check (id = 1),
  trigger_key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  busy_until timestamptz not null default 'epoch',
  lease uuid,
  last_ok timestamptz
);
alter table public.stroopline_monitor enable row level security;
revoke all on public.stroopline_monitor from public, anon, authenticated, service_role;
grant select on public.stroopline_monitor to service_role;
grant update (state, busy_until, lease, last_ok) on public.stroopline_monitor to service_role;
insert into public.stroopline_monitor (id) values (1);

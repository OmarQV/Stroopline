# Enterprise pilot

[Hosted OpenAPI 3.1](https://nsanajedxdrhmwhhyfjp.supabase.co/functions/v1/enterprise/v1/openapi.json) · [Console](https://stroopline.vercel.app/enterprise.html) · [Bilingual developer guides](https://stroopline.vercel.app/docs.html)

The public app remains usable without an account. Enterprise is a private pilot. No subscriptions or payments are collected. The same tracing engine runs inside the Edge Function. All Stellar access from this API is read-only. The lab is separate and uses Testnet.

## Operator setup

1. Run the versioned Supabase migrations in order. The `stroopline` schema stays outside exposed schemas. RLS denies direct clients by default. Server-only RPC functions in public use invoker rights and explicitly limit execution to service_role. Never grant browser roles access to either the tables or these functions.
2. Deploy from the repository root with `supabase functions deploy enterprise --use-api --no-verify-jwt --remote=PROJECT_REF`. This specific function validates its own Bearer tokens, and its internal worker checks a separate scheduler secret. OpenAPI and CORS preflight are public. The operator Telegram function has its own credentials. For a fork, update the host in contract.ts, allowed browser origin and the publishable key in web/src/enterprise.ts. Keep privileged credentials out of Vite.
3. Create and confirm a user in Supabase Auth. Verify the intended email with the person before granting access. Use their Auth UUID in the operator SQL below. One identity belongs to one organization. Run exactly once for a new team. Membership remains operator-managed. Removing a member does not revoke organization API keys. Revoke those separately.
4. Activate Cron once with the schedule below. Change the host to match the same project. Never send a trigger token to an external service. The hosted Stroopline pilot already has this schedule.
5. Use the security advisor after changes. Enable leaked password checks where supported. Before accepting sensitive casework, define retention and deletion procedures, invite policy, MFA, gateway-level abuse protection, backups, monitoring and incident response. This pilot is not audited.

```sql
-- Provision only after verifying the user. Replace both placeholders.
with person as (
  select id from auth.users where id = 'USER_UUID'::uuid
  and email_confirmed_at is not null and not is_anonymous
), team as (
  insert into stroopline.orgs(name) select 'TEAM_NAME' from person returning id
)
insert into stroopline.members(org,user_id,role)
select team.id,person.id,'owner' from team cross join person;

-- For another confirmed user in the same team, choose analyst or viewer.
insert into stroopline.members(org,user_id,role)
select 'ORG_UUID'::uuid,id,'viewer' from auth.users
where id='OTHER_USER_UUID'::uuid and email_confirmed_at is not null and not is_anonymous;
```

```sql
select cron.schedule('stroopline-enterprise','* * * * *','select net.http_post(url:=''https://PROJECT_REF.supabase.co/functions/v1/enterprise/v1/jobs'',headers:=jsonb_build_object(''Content-Type'',''application/json'',''x-stroopline-worker'',token),body:=''{}''::jsonb,timeout_milliseconds:=45000) from stroopline.worker where exists(select from stroopline.watch) or exists(select from stroopline.events where due<=now())') as job_id;
-- To stop enterprise polling only, run the next line separately after uncommenting.
-- select cron.unschedule('stroopline-enterprise');
```

## Operator and integration access

Sign in on enterprise.html with a confirmed email and password. Access tokens remain in memory and expire. Reloading clears the client. Sign out to request local session revocation. As with any bearer deployment, protect tokens until expiry. The server resolves Auth users on each request and looks up organization membership from PostgreSQL. A registered account alone grants no access. CORS is a browser control, never an authentication method.

| Role | Access |
| --- | --- |
| viewer | Read cases, reports, timeline, payments, events, usage and watches. Verify a file. |
| analyst | Viewer permissions plus trace, store evidence, attach receipts, draft tickets and manage watches. |
| owner | Analyst permissions plus audit, key lifecycle and approved webhooks. Requires a user session. |

Issue a key under API keys. Store it once on the server. Only the digest is persisted. Keys expire in 90 days and cannot receive owner privileges. Replace then revoke the previous key. Do not put keys in query strings or browser configuration.

For a read-only check from Bash, set STROOPLINE_KEY through your secret manager and run the following in a private directory.

```bash
API=https://nsanajedxdrhmwhhyfjp.supabase.co/functions/v1/enterprise/v1
curl -fsS "$API/usage" -H "Authorization: Bearer $STROOPLINE_KEY"
curl -fsS "$API/trace" -H "Authorization: Bearer $STROOPLINE_KEY" -H "Content-Type: application/json" -d '{"network":"testnet","transaction":"e85b512eca8614b2c40bf38e8869e9f3f9a7246b10219e32d33f1a743285b060"}' > request.json
curl -fsS "$API/verify" -H "Authorization: Bearer $STROOPLINE_KEY" -H "Content-Type: application/json" --data-binary @request.json
```

The sample transaction may disappear after a Testnet reset. Substitute a recent lab theft hash. Trace returns an unsigned file. Verify checks structure, digest, signature and whether the signer is an affected account. It does not independently replay history or establish intent. Review the trace before submitting the same body to POST /cases. That action shares the original file including addresses and memos across the team. Duplicate digests keep the first file, including its original signature status. Sign before saving if a signature is required. Recovery bundle import uses only the original. Submit matching later transaction hashes to POST /recovery/{id}. Review each payment's relationship to the incident. A payment can exceed the amount reported. Payments are deduplicated by operation within a case. Units are decimal strings of stroops. GET /reports/{id} exports original JSON. Use the public app for PDF and HTML.

## Quotas and audit

Organization limits are 60 requests per rolling minute, five trace attempts per minute, 10,000 requests per UTC calendar month by default, 100 cases, five Testnet watches and ten unexpired keys. Input is limited to 400,000 bytes per request and 320,000 bytes per stored canonical file. Quotas include authenticated role denials. Audit contains access decisions, route templates, timestamps, resource IDs and actor IDs. It excludes request bodies and does not prove a successful response. Unauthenticated traffic and quota rejections are outside the organization log. Use platform logs for those. Check monthly usage before retrying 429 responses. API key and case metadata remain until operator removal. Pause an organization by setting active to false. Only the operator can purge records.

## Alerts and tickets

The worker checks up to eight watches and eight queued events per minute when work exists, with up to 100 payment operations per watch. Use GET /events for recent references. Events reflect activity, not a theft determination. Testnet availability and scheduler delays affect latency. Worker claims are timestamped before making requests. A failed watch read leaves the cursor unchanged. The [private Telegram monitor](telegram.md) is a separate operator tool.

For each approved receiver, the operator must confirm ownership and review DNS, TLS and destination privacy. Configure Edge Function Secrets named HOOK_URL_<ORG> and HOOK_SECRET_<ORG> where ORG is the uppercase organization UUID with underscores in place of hyphens. Use a dedicated public HTTPS endpoint without credentials, nonstandard ports, query or fragment. Use a random signing secret of at least 32 bytes. Do not allow internal destinations. Owners can enable or disable delivery via POST /webhooks with {"enabled":true} or {"enabled":false}. Disable delivery and confirm outstanding attempts have ended before changing the receiver. The API never accepts an arbitrary destination URL.

Receivers should use the unmodified body and verify the lowercase hex HMAC-SHA256 of the ASCII X-Stroopline-Time header, a literal dot and the raw body using the shared secret. Compare in constant time, enforce a narrow timestamp window and deduplicate Idempotency-Key (event UUID). Acknowledge success with HTTP 2xx. Delivery makes up to five attempts. Disabling stops pending retries. The body contains only id, kind, resource and created_at. Kinds are case.created, receipt.added and payment.activity. Investigate undelivered rows after five attempts. No external destination is enabled by default.

POST /tickets returns a reviewed Linear draft URL. Opening the URL shares the network and a short reference with Linear. Creation is manual. The [Zendesk adapter](tickets.md) runs separately with a private authorized account. There is no automated outbound ticket creation in this pilot.

## Testing

Run npm run typecheck, npm test, npm run web:build and npm run test:web. Browser tests use simulated authentication. For a live isolation and Testnet smoke test, an authenticated project operator can run `node scripts/enterprise-smoke.ts nsanajedxdrhmwhhyfjp`. This creates two disposable tenants with short-lived test keys and removes them by exact UUID in a finally block. If the process is interrupted, inspect the test tenants before cleanup. Do not use production evidence for the test.

## Public practice and service checks

Use the [team demo](https://stroopline.vercel.app/docs.html#workspace) without a tenant. It validates the bundled Testnet example, then simulates watch changes, a later return and a ticket draft in memory. Navigation resets the exercise. No request reaches the enterprise API.

The [playground](https://stroopline.vercel.app/docs.html#playground) shows the request and a local result for verification, timeline, recovery before receipts and ticket drafting. The [delivery exercise](https://stroopline.vercel.app/docs.html#delivery) signs the timestamp and raw body with a temporary HMAC key. Its in-memory receiver rejects altered bytes and timestamps over five minutes away and ignores repeated event IDs. This exercise does not configure your production receiver.

The [status page](https://stroopline.vercel.app/docs.html#status) queries both networks' Horizon roots and RPC health plus the public OpenAPI schema only after a click. Each check has a nine-second timeout. Private queues, credentials, delivery and availability over time need separate operator monitoring.

# Telegram pilot on Stellar Testnet

This is a single-operator companion to the public site. It polls Telegram and the public Horizon Testnet account payments endpoint. It needs no wallet, seed or signing access. It cannot freeze funds. A payment history event does not prove a theft or a refund.

This private operator chat is separate from [enterprise event monitoring](enterprise.md). The [mobile preview](https://stroopline.vercel.app/docs.html#telegram) uses a simulated keyboard and never contacts Telegram.

## Private chat

Send `/start` privately and select **English** or **Español**. The bot saves the choice in its existing private state. Older chats keep Spanish until you switch. Changing the language preserves every watch, pause flag and payment cursor.

Tap **🔎 Watch** or **🔎 Vigilar** and paste only the public Testnet address (56 characters starting with G) into the reply field. You can also paste it directly into the chat. Repeat for up to five different addresses in this one private chat. Each account starts after its latest operation. Allow one polling cycle per reply. Never send a secret key.

| Command | Effect |
|---|---|
| `/language` or `/idioma` | Choose English or Spanish. Shortcuts are `/en` and `/es`. |
| `/test` or `/prueba` | Check the connection with a private reply. |
| `/status` or `/estado` | List the accounts and their individual status. Matching short labels expand to full addresses. |
| `/watch` or `/vigilar` | Open the reply field. The shortcut `/vigilar G…` still works with a full address. |
| `/cancel` or `/cancelar` | Return to the keyboard without changing an existing watch. |
| `/pause` or `/pausar` | Choose a watch and keep its cursor for later. |
| `/resume` or `/reanudar` | Catch up from the saved cursor. |
| `/remove` or `/quitar` | Remove one account and its cursor. With just one account this takes effect immediately. |

Only the configured private Telegram chat and sender may use those commands. The payment monitor reads at most 100 new operations per active account per cycle. It checks accounts in parallel and saves each cursor after Telegram accepts that notification. A failed lookup leaves the other watches running. Existing single-account watches migrate automatically on the next poll. If a database write fails after Telegram accepts a message, that message may repeat. Delays, network resets, interrupted polling or provider retention can affect coverage. The browser's case monitor separately handles freezes and releases.

## Operator setup

1. Create a dedicated Supabase project. Enable RLS. Keep automatic grants to new tables off. Run the included migrations in order. The table is restricted to the server, with no access for public clients. Do not expose the scheduler credential in a query result.
2. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in **Edge Functions → Secrets**. Never commit these values. The chat ID is the numeric ID of the private conversation, not the bot's identifier. The code checks the expected bot username. Forks must set their own username in the validation code and tests. This bot cannot coexist with an active webhook or another Telegram poller using the same token.
3. Deploy only the `stroopline-bot` function with the Supabase CLI. The function checks its own private scheduler key, so gateway JWT validation is disabled for this function alone. Calls without that key must return 401.
4. To check the configuration without sending messages, run the SQL below as the project owner after replacing PROJECT_REF with the reference of this exact project. Never send this header to another domain. Inspect the matching request ID in `net._http_response` for a 200 status and `ready`. A 503 indicates a configuration or provider error.
5. To correct an unknown chat ID, have the intended operator send a fresh random 6–12 digit code privately to the bot. Within 15 minutes, use the same SQL with the path ending in `/pair` and the body `jsonb_build_object('code','YOUR_ONE_TIME_CODE')`. This sends only that chat its own identifier. Update the secret, then repeat the check. Pairing does not grant permission or change the stored secret automatically.
6. Enable the schedule only after a successful check. A 30-second interval is about 86,400 calls per 30 days. Monitor failures, quotas and database growth. Supabase Free may pause inactive projects. No continuous availability guarantee applies.

```sql
select net.http_post(url := 'https://PROJECT_REF.supabase.co/functions/v1/stroopline-bot/check', headers := jsonb_build_object('Content-Type','application/json','x-stroopline-trigger',trigger_key), body := '{}'::jsonb, timeout_milliseconds := 58000) as run_id from public.stroopline_monitor where id=1;
```

```sql
select cron.schedule('stroopline-telegram', '30 seconds', 'select net.http_post(url := ''https://PROJECT_REF.supabase.co/functions/v1/stroopline-bot'', headers := jsonb_build_object(''Content-Type'',''application/json'',''x-stroopline-trigger'',trigger_key), body := ''{}''::jsonb, timeout_milliseconds := 58000) as run_id from public.stroopline_monitor where id=1') as job_id;
```

To check the last healthy poll, use `select last_ok from public.stroopline_monitor where id = 1;`. To stop all polling, use `select cron.unschedule('stroopline-telegram');`. The pause button affects payment checks only. Telegram holds chat messages under its own policies. Removing a watch does not erase Telegram history.

## Tests

Run `npm run typecheck` and `npm test`. The automated suite uses simulated services. For the hosted smoke test, use the private chat, send `/prueba`, then check `/estado` and confirm only the intended account receives replies. Test payment monitoring only with a disposable Testnet address.

1. Run `node scripts/telegram-payment.ts prepare` to fund a disposable address with Friendbot. The script discards its private key.
2. Paste the printed public address in the bot and wait for **Vigilancia activa**. The funding operation sets the starting point.
3. Run `node scripts/telegram-payment.ts send ADDRESS` with that public address. Each invocation sends a new payment of 0.01 test XLM from another disposable Testnet account.
4. Compare the **Pago recibido · 0.01 XLM** explorer link against the script output. Use **🗑 Quitar** when done.

[Supabase Cron](https://supabase.com/docs/guides/cron) · [Edge Function secrets](https://supabase.com/docs/guides/functions/secrets) · [Telegram Bot API](https://core.telegram.org/bots/api)

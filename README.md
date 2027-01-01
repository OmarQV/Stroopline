# Stroopline

**Trace a disputed Stellar payment from the first transfer to the last verified refund.**

Stroopline helps **wallet support and incident response teams** investigate reports of stolen funds on Stellar. Paste a transaction hash to follow the money, identify who can still act and prepare a case another team can verify.

**[Watch the 90-second demo](https://youtu.be/SS4YBIuCCnw)** · [Open the app](https://stroopline.vercel.app/) · [Run the Testnet lab](https://stroopline.vercel.app/lab.html) · [How to run](#how-to-run) · [Judge guide](docs/judges.md)

<a href="https://youtu.be/SS4YBIuCCnw">
  <img src="docs/stroopline-demo.jpg" width="640" alt="Watch Tracing Stolen Funds on Stellar — Stroopline in 90 Seconds on YouTube">
</a>

**In the video** · The investigation uses saved Mainnet records. The recovery uses real Stellar Testnet transactions, scripted roles and a simulated exchange, shown in compressed time. Of 1,000 TESTUSD, **900 returned** and **100 remained outstanding**. The Telegram alert comes from a separate test.

[Case opened](https://stellar.expert/explorer/testnet/tx/1941a0d9f9f559be0b68f32c1614ed2c0a3407bb0521a6064d38731bccc12c20) → [Freeze confirmed](https://stellar.expert/explorer/testnet/tx/b375abeabd08d8dcfa3e26e6675e640d94e666d1e660eea7f9ae7ae9e877d119) → [Payment rejected](https://stellar.expert/explorer/testnet/tx/6325fd61654360b999931abe33fe97e2e44de2a1652ad9d8216a2d789a45ec06) → [900 TESTUSD returned](https://stellar.expert/explorer/testnet/tx/35369690515cbe33e6f9d516cd1702e49cefb948bc0bc6656974ed8c473a3ae4)

## How it works

1. **Trace the transfer.** The engine reads Stellar transactions and reconciles each asset in integer stroops. For mixed balances it estimates the reported share using first-in, first-out (FIFO).
2. **Prepare a response.** An exchange gets the deposit, operation ID and memo. An issuer sees the amount attributed to the claim and what other funds a restriction could affect.
3. **Check the outcome.** A signed case preserves the original claim. The Testnet Soroban registry asks the asset contract to confirm a freeze. Later payments are checked against the ledger separately.

Mainnet access is **read-only**. Filing a case cannot freeze or recover funds. [Operator guide](docs/incident.md) · [Coverage and limits](docs/limits.md) · [Architecture](#architecture)

## Start here for judges

**[Open the three-minute checklist](https://stroopline.vercel.app/docs.html#proofs)** · No account, wallet or installation required. The signed example comes from a separate lab run, so its transaction hashes differ from the video.

| Check | Action | Expected evidence |
|---|---|---|
| 1. Recovery | Open the [signed case](https://stroopline.vercel.app/app.html#example) and compare **Report** with the [Testnet payment](https://stellar.expert/explorer/testnet/tx/4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0). | The original covers 1,000 TESTUSD. A later payment returns 900. The simulated exchange received the remaining 100. |
| 2. Integrity | In the [local API exercise](https://stroopline.vercel.app/docs.html#playground), choose **Change one stroop**, then **Restore original**. | The altered copy fails both the hash and signature checks. The original passes both. |
| 3. Source | Open the [Stellar Expert record](https://api.stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM). | Look for `validation.status` = `verified`, repository `OmarQV/Stroopline` and commit [510dcbb](https://github.com/OmarQV/Stroopline/commit/510dcbbbdedbc08a578b3eac704974d0efdbb6be). |

If Testnet resets or a lookup fails, the [saved result](https://stroopline.vercel.app/example.html) describes the earlier run. Leave the live check unmarked. To investigate a real incident, open [YieldBlox](https://stroopline.vercel.app/app.html#yieldblox) and compare amounts **accounted for** with repayments in **Report**. See the [independent checks](docs/judges.md#independent-checklist).

Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) · [DoraHacks submission](https://dorahacks.io/build/56589/)

## How to run

**Hosted demo** · Open the [lab](https://stroopline.vercel.app/lab.html) and select **Try it live**. The lab creates disposable Testnet accounts. You can complete all ten steps without a wallet.

**Local demo** · Install Git, Node.js **22.18 or newer** and npm. The demo needs internet access to send **Testnet transactions**. No credentials or environment variables are required.

```bash
git clone https://github.com/OmarQV/Stroopline.git
cd Stroopline
npm ci
```

Start the demo from the repository root with one command.

```bash
npm run demo
```

Expect ten steps, including a rejected spend after the freeze, a 900 TESTUSD return and a closed case. The CLI saves a signed `.case.json` and a `.recovery.json` with the receipt in the current directory. Keep these files private. If the network is unavailable, after installation use `npm run trace yieldblox` for a saved Mainnet trace. Check for eight accounts and zero unexplained stroops within coverage.

- **Web** — `npm run web` starts Vite. Open the local URL it prints, normally [localhost:5173](http://localhost:5173/).
- **Local checks** — run `npm run typecheck`, `npm test`, `npm run web:build`, then `npm run test:web`. See [browser prerequisites, live opt-in and Rust checks](AGENTS.md).
- **CLI** — [save, check and watch a case](#reproduce-a-case).

### Environment variables

| Where | Names | Required for |
|---|---|---|
| Public website, CLI demo, local MCP, saved examples | None | No `.env` or personal wallet needed. |
| Playwright, optional | `BROWSER_CHANNEL`, `LIVE_TESTNET` | Override the browser channel or set `LIVE_TESTNET=1` to include a fresh Testnet run. |
| [Enterprise API client](docs/enterprise.md) | `STROOPLINE_KEY` | Server-side example requests for an authorized workspace. |
| Supabase Edge Functions | `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` or fallback `SUPABASE_SERVICE_ROLE_KEY` | Hosted functions use the project URL and one privileged key source. |
| [Signed delivery](docs/enterprise.md) | `HOOK_URL_<ORG>`, `HOOK_SECRET_<ORG>` | Optional approved receiver per organization. Replace hyphens in its uppercase UUID with underscores. |
| [Telegram pilot](docs/telegram.md) | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Private operator bot on Supabase. |
| [Zendesk CLI](docs/tickets.md) | `ZENDESK_SUBDOMAIN`, `ZENDESK_EMAIL`, `ZENDESK_API_TOKEN` | Preview needs the subdomain only. A real send also requires authorized credentials and explicit confirmation. |

Keep private credentials in the operator's secret manager or function secrets. Never put them in Vite, browser storage, fixtures or Git.

## Live, simulated & planned

| Status | Available today | Boundary |
|---|---|---|
| Live · public | Mainnet reads, Testnet lab, local file verification and [six MCP tools](mcp/README.md) | Mainnet is read-only. The lab uses real Testnet transactions with scripted roles and a simulated exchange. |
| Saved | [Three incidents](#three-real-cases) and a [signed recovery file](web/public/lab.recovery.json) | Historical observations. Check current balances and later payments separately. |
| Private pilot | Team API, case storage, scoped access, signed webhooks and a separate Telegram monitor | Requires authorization. Telegram covers up to five Testnet accounts in one operator chat. |
| Local simulations | Workspace, API playground, webhook simulator, restriction impact and illustrated channel previews | No delivery, account restriction or external ticket creation. |
| Pending | External issuer validation, security audit and an authorized live ticket trial | Linear opens a draft. Zendesk delivery has been tested with a substitute receiver only. The registry is Testnet-only. |

## Planned technical review with TilcAI

<a href="https://www.tilcai.com/en"><img src="web/public/tilcai-icon.png" alt="TilcAI" width="64" height="64"></a>

[TilcAI](https://www.tilcai.com/en) builds payment infrastructure for AI agents. Its team has agreed to evaluate a support scenario with Stroopline. If a customer disputes an agent’s payment, can an operator use the report alone to identify the refund, locate the outstanding balance and prepare a request for the recipient?

**Status** · The review is pending. Stroopline’s developer also leads TilcAI. This collaboration has produced no independent user results or production integration.

[Try the signed Testnet case](https://stroopline.vercel.app/app.html#example) · [Review protocol and expected evidence](docs/judges.md#tilcai-review)

## Architecture

[Explore the interactive diagram](https://stroopline.vercel.app/docs.html#architecture). The public engine follows payments in arrival order (FIFO) and prepares a report. On Testnet the registry records a claim and checks the issuer's freeze. A later receipt is checked against the ledger independently.

```mermaid
flowchart TD
    A["Mainnet reads or saved snapshot"] --> B["FIFO tracing and reconciliation"]
    B --> C["Case file and support report"]
    D["Testnet lab"] --> E["Signed case"]
    E --> F["Soroban registry"]
    F -->|checks freeze| G["Stellar Asset Contract"]
    E --> H["Recovery bundle"]
    I["Later Testnet payment"] -->|reference| H
    H --> J["Verify signature and look up payment"]
    C -. optional handoff .-> K["Authorized team API"]
    K --> L["Supabase and approved webhooks"]
```

## Stellar integration

| Component | Stroopline uses it to | Inspect |
|---|---|---|
| Horizon | Read transfers, operation IDs, memos and balances | [Source adapter](engine/src/source.ts) · [payment example](https://stellar.expert/explorer/testnet/tx/4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0) |
| Stellar RPC and CAP-77 | Read restrictions and draft validator settings for review | [SLP-0006 and SLP-0008 comparison tests](engine/test/proposal.test.ts) |
| SEP-53 | Check a reporter's signed message over the case hash | [Verification](engine/src/verify.ts) · [wallet example](docs/testnet.md#signed-with-a-wallet) |
| Soroban and the Stellar Asset Contract | Ask the asset about authorization and balance in `confirm_freeze` | [Contract source](contracts/case-registry/src/lib.rs) · [Testnet transactions](docs/testnet.md) |
| Stellar Expert, Stellar Registry and SEP-58 | Compare deployed code with source and reproduce a separate build | [Verification records and scope](docs/registry.md) |

**Active Testnet registry** · `CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM`. Build verification establishes provenance. A security audit is still pending.

### Inspect the testnet contracts

| Purpose | Stellar Registry | Code |
|---|---|---|
| **Live lab and new CLI cases** | [stroopline-case-registry-expert](https://testnet.rgstry.xyz/contracts/unverified/stroopline-case-registry-expert) · [Verified Build · WASM v0.1.0](https://testnet.rgstry.xyz/wasms/unverified/stroopline-case-registry-expert/v/0.1.0) | [Stellar Expert](https://stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM) · [GitHub release](https://github.com/OmarQV/Stroopline/releases/tag/stroopline-testnet-52412428370-1_contracts_case_registry_case-registry_pkg0.1.0_cli30.1.0) |
| Look up earlier lab cases | [unverified/stroopline-case-registry](https://testnet.rgstry.xyz/contracts/unverified/stroopline-case-registry) | [WASM v0.1.0](https://testnet.rgstry.xyz/wasms/unverified/stroopline-case-registry/v/0.1.0) · [Stellar Expert](https://stellar.expert/explorer/testnet/contract/CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC) |
| Reproduce the build from published source | [unverified/stroopline-case-registry-sep58](https://testnet.rgstry.xyz/contracts/unverified/stroopline-case-registry-sep58) | [SEP-58 recipe](https://testnet.rgstry.xyz/wasms/unverified/stroopline-case-registry-sep58/v/0.1.0) · [Rebuild and compare](docs/registry.md#reproduce-the-sep-58-build) |

Stellar Registry shows **Verified Build** on both the active contract and its WASM. Stellar Expert [matched the deployed code](docs/registry.md#stellar-expert-source-verification) to [commit 510dcbb](https://github.com/OmarQV/Stroopline/commit/510dcbbbdedbc08a578b3eac704974d0efdbb6be). The `unverified/` prefix in the links identifies the registry namespace.

All three builds share the same contract source and keep separate case records. Case lookup also reads the original address for earlier records. Two clean builds reproduced the separate SEP-58 binary.

## Developer tools and enterprise pilot

[Developer guides](https://stroopline.vercel.app/docs.html) · [OpenAPI 3.1](https://nsanajedxdrhmwhhyfjp.supabase.co/functions/v1/enterprise/v1/openapi.json) · [Team console](https://stroopline.vercel.app/enterprise.html) · [Operator setup](docs/enterprise.md)

Without credentials, [try a team case](https://stroopline.vercel.app/docs.html#workspace), [run four API examples](https://stroopline.vercel.app/docs.html#playground) or [test signed webhook delivery](https://stroopline.vercel.app/docs.html#delivery). These browser simulations use no private workspace and send no tickets or events. [Check public services](https://stroopline.vercel.app/docs.html#status) separately on demand.

The public map, lab and file checker work without signing in. The optional private workspace lets a team trace payments, check signatures, store original evidence, attach later payments and review access decisions. The console sends files to the API for verification and stores cases only on request. Everyone in a workspace can read its saved evidence.

[Explore five interactive examples](https://stroopline.vercel.app/#channels) for tracing, MCP, Telegram, the API and support tickets. These illustrated replays never submit a request.

The API accepts confirmed member sessions and revocable, scoped server keys. Testnet monitoring emits events. Operators can approve an HTTPS receiver for signed webhooks. Telegram remains a separate single-operator pilot. The API has no signing authority and no billing integration.

## Try it in the browser

| Start with | What to look for |
|---|---|
| [A transaction](https://stroopline.vercel.app/) | Choose Mainnet (read-only) or Testnet, paste a hash or explorer link and follow the transfer. Scroll down for the Aquarius map, the YieldBlox walkthrough, and the public and invitation-only enterprise modes. |
| [An incident](https://stroopline.vercel.app/app.html#yieldblox) | Replay the transfers. Open **Report** for the executive summary, support ticket, CSV/PDF/HTML exports and live comparison, **Vote** for account history and exposure, or **Watch** for movements and released freezes. |
| [A recovery](https://stroopline.vercel.app/lab.html) | Run without a wallet. Of 1,000 test dollars, 900 return and 100 reach the simulated exchange, with a recovery summary and ledger milestones. Open the case in the same tab to check the return. |
| [A signed sample](https://stroopline.vercel.app/app.html#example) | Open a victim-signed testnet recovery bundle in one click without running the lab, or read the [offline snapshot](https://stroopline.vercel.app/example.html) if testnet is slow. |
| [A change to evidence](https://stroopline.vercel.app/) | Change one stroop in a signed sample. See why replacing its hash cannot restore the signature. |

**Support integrations.** Open a minimal Linear draft in **Report** or preview a private Zendesk note from a ticket JSON file. [Review what leaves the device](docs/tickets.md) before sharing.

**Hand off a case.** Copy an internal **support ticket** or download TXT, Markdown, JSON, formula-safe **Movements CSV**, PDF or offline HTML for human review. Keep the original `.case.json` for verification and signing. To transfer the investigation to another device, download the **Recovery bundle** and open its `.recovery.json` in [Check a case](https://stroopline.vercel.app/app.html#check). The second browser checks the payment references against the network. A human must still establish their purpose.

## Command-line workflows

### Reproduce a case

```bash
npm run trace aquarius
npm run trace yieldblox
npm run case:save mercado-bitcoin mb.case.json
npm run case:verify mb.case.json
npm run case:propose mb.case.json
npm run watch mb.case.json
```

Use a transaction hash in place of an example name to read live data. Verification replays the case against public data where available. The proposal is a draft. Watching runs until you press Ctrl+C.

### Testnet and agents

The optional [private Telegram monitor](docs/telegram.md) checks new payment history for up to five Stellar Testnet accounts using Supabase Cron and an Edge Function. Only the configured private chat can control it. Use `/start` to choose English or Spanish and `/language` to switch without losing watches. Each watch has its own pause control and payment cursor. It runs separately from the browser and cannot sign or submit transactions.

`npm run demo` runs the same ten steps as the lab. Fresh accounts stage a theft, a victim signs the case, the issuer freezes 900, the registry asks the asset to confirm the freeze, the attempted transfer fails and the issuer returns 900. [Inspect transactions and costs](docs/testnet.md). To use your wallet, select the wallet option in the lab on testnet.

The [local MCP server](mcp/README.md) exposes six tools over stdio. It can trace, draft, check, save and look up cases. It never signs or sends transactions.

## Three real cases

Results from the [saved snapshots](fixtures/README.md) cover the Stellar assets visible to the engine.

| | Mercado Bitcoin, 2 Nov 2026 | YieldBlox, 22 Feb 2026 | Aquarius pools, 6 Dec 2026 |
|---|---|---|---|
| Accounts followed | 1 | 8 | 1 |
| Unexplained funds | 0 | 0 | 0 |
| Difference from the ledger | 0 stroops | 0 stroops | 0 stroops |
| Where it is | Still in the first account. Circle froze the USDC and EURC, and the validators the XLM | 48.1M XLM in three accounts, frozen by the validators | It all left as XLM |
| Who received the rest | Nobody | ChangeNow (3.92M XLM, 17 payments) and Binance (3.61M XLM), among others | NearIntents and Changelly, and three accounts without a public name |

**XLM has no issuer, but Stellar's validators can freeze it by a vote** ([CAP-77](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0077.md)). They did it for the first two thefts. From public data alone, Stroopline writes the same network setting they voted on, byte for byte: [SLP-0006](https://github.com/stellar/stellar-protocol/blob/master/limits/slp-0006.md) for YieldBlox and [SLP-0008](https://github.com/stellar/stellar-protocol/blob/master/limits/slp-0008.md) for Mercado Bitcoin. [A test](engine/test/proposal.test.ts) compares them.

For Aquarius, the NearIntents deposit totals **236,626.4056416 XLM**. FIFO attributes **143,116.6142139 XLM** to the reported flow. The request includes both figures, the operation reference and the memo. [The team that was robbed](https://x.com/ultrastellar/status/2131078621083419090) says that NEAR froze a swap of 236,626 XLM.

## How to read the result

- Each asset balances separately in integer stroops. The engine accounts for holdings, deliveries, conversions, fees and any unexplained difference.
- Service requests identify each payment by transaction, operation and movement index, including the memo when present.
- The vote review highlights other funds in traced balances, creation history and earlier activity. A missing creation record or an age of at least 30 days excludes the account from automatic drafting.
- The report shows individual frozen contract data keys for identified contracts. A key match alone cannot establish that a payment is blocked.
- The [incident timeline](docs/incident.md) shows UTC and elapsed time, plus milestone intervals. The report separates the fixed ledger snapshot from **Compare with today** and declares what is traced, modelled or outside scope.
- **Watch** and MCP `check_news` report outgoing movements, new freezes and released restrictions (restored issuer authorization or removal from CAP-77) while open.
- Exact Circle CCTP and LayerZero addresses are identified by network. Investigators still need the bridge message and destination records to extend a trace.
- [Browser checks](AGENTS.md) run against a production build. [Registry checks](docs/registry.md) compare the name, owner and code with testnet.

## Structure

| Folder | Contents |
|---|---|
| [`engine`](engine) | Tracing, balancing, who can act, the case file and its verifier |
| [`fixtures`](fixtures) | Saved public data from three real 2026 incidents |
| [`demo`](demo) | The staged theft on testnet and the calls to the registry. The terminal and the web share it |
| [`scripts`](scripts) | The demo in the terminal, and the scripts that save the fixtures and measure the stability |
| [`contracts/case-registry`](contracts/case-registry) | Soroban contract and its tests |
| [`web`](web) | Live theft, tracing, case view and verifier, in the browser |
| [`mcp`](mcp) | The engine as tools for an AI agent |
| [`supabase`](supabase) | Database migrations and Edge Functions for the private pilot |
| [`docs`](docs) | Guide for judges, contract and transactions, stability, known limits |

## Limits

- Only the issuer or a validator vote can impose the restrictions described in the report. The registry records claims and confirms the observed asset state.
- The trail stops at exchanges, contracts, very busy accounts and after three hops. Each stop is listed with its amount and reason.
- FIFO estimates the share of a mixed transfer. It cannot establish ownership or intent.
- The Testnet contract has not been independently audited. No issuer has used it in a live incident.

[All known limits](docs/limits.md)

## Project history

Development of Stroopline began on 24 December 2026 for this hackathon. The author had explored verifiable case reports on Ethereum before. All implementation code for Stroopline was written from scratch.

## License

[MIT](LICENSE)

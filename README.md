<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/public/stroopline-dark.png">
  <img src="web/public/stroopline-light.png" alt="Stroopline" width="84" height="84">
</picture>

# Stroopline

**Trace a reported theft on Stellar, find who can still act and verify what came back.**

[Open Stroopline](https://stroopline.vercel.app/) · [Run the testnet lab](https://stroopline.vercel.app/lab.html) · [Judge guide](docs/judges.md) · [Operator guide](docs/incident.md) · [Limits](docs/limits.md)

**Start with the [evidence center](https://stroopline.vercel.app/docs.html#proofs).** Check the signed snapshot, the separate return transaction and the source of the active contract. In [Report](https://stroopline.vercel.app/app.html#yieldblox), compare the amounts accounted for with actual repayments. Simulate an account restriction and review the other balances it could affect. Export a separate identifier-free summary as PDF or text.

When a customer reports a theft, a wallet's support team has a transaction hash. An exchange needs the specific deposit, operation and memo. An issuer needs to know which balance is affected and how much of it is outside the report. Stroopline connects those steps in a case both teams can check independently.

Built for [Stellar Hacks Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) in December 2026. Mainnet access is read-only. The [Soroban registry](docs/testnet.md) runs on testnet.

On the [map](https://stroopline.vercel.app/app.html), choose **Trace** to paste a hash. Select any account for its details or open **Who can act** to review the destinations, download the case or sign it. The [testnet lab](https://stroopline.vercel.app/lab.html) links directly to the opening, freeze confirmation, rejected payment and return.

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

## How to run

Use Node.js 22.18 or newer. No environment variables, private keys or account setup are required. Once dependencies are installed, **`npm run demo`** starts the full testnet demonstration. The saved examples and tests work offline after installation.

```bash
npm ci
npm run demo
```

For local development and offline checks after installation, run

```bash
npm run typecheck
npm test
npm run web:build
npm run web
```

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
| [`docs`](docs) | Guide for judges, contract and transactions, stability, known limits |

## Limits

- A case records a claim and blocks nothing.
- Freezing is the issuer's decision, or a vote of the validators. The vote is exceptional: they did it twice in 2026, for millions of XLM.
- The trail stops at exchanges, contracts, very busy accounts and after three hops. Each stop is listed with its amount and reason.
- Mixed funds are split first in, first out. That is a convention, not proof of which coin moved.
- Mainnet is read-only. The contract is for testnet and is not audited.
- No issuer has used it yet.

[All known limits](docs/limits.md)

## What is new

Development of Stroopline began on 24 December 2026 for this hackathon. The author had explored verifiable case reports on Ethereum before. All implementation code for Stroopline was written from scratch.

## License

[MIT](LICENSE)

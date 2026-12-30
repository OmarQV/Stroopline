# Guide for judges

## Independent checklist

Open [Evaluate Stroopline](https://stroopline.vercel.app/docs.html#proofs) from the home page. Allow about three minutes for the first three checks. Each link in the checklist opens separately. Tick only results you have checked. The counter is a manual aid for this tab. Reset clears the marks. No reviewer identity, score or case is submitted.

- [ ] **Return.** Open the [signed report](https://stroopline.vercel.app/app.html#example). Compare the [bundle](../web/public/lab.recovery.json) payment reference with the [Horizon operations](https://horizon-testnet.stellar.org/transactions/4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0/operations). There is a clawback and a payment for 900 TESTUSD in one transaction. Count the payment back to the reporter once. The original amount is 1,000 and the outstanding amount is 100.
- [ ] **Signature.** In [POST /verify](https://stroopline.vercel.app/docs.html#playground), change one stroop. Check that the hash comparison fails and the signature becomes invalid. Restore the original and confirm both pass. This checks the signed snapshot only.
- [ ] **Code.** Find `validation.status`, `repository` and `commit` in the [Testnet contract record](https://api.stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM). Expect `verified`, `OmarQV/Stroopline` and [510dcbb](https://github.com/OmarQV/Stroopline/tree/510dcbbbdedbc08a578b3eac704974d0efdbb6be/contracts/case-registry). This check establishes source provenance only.

For a deeper review, [switch between both networks](https://stroopline.vercel.app/docs.html#architecture). The diagram changes locally. A new Testnet run requires starting the lab separately.

- [ ] **Real incident.** Run `npm run trace yieldblox` after [setup](../README.md#how-to-run). Compare the saved USDC, XLM and USTRY rows with the report. Each unexplained balance should be zero within coverage. This measures reconciliation, not recovery.
- [ ] **Fresh run.** Start the [Testnet lab](https://stroopline.vercel.app/lab.html) with disposable accounts. Check the rejected payment after freeze confirmation, then the later 900 TESTUSD payment. Reopen the bundle in a fresh browser and compare the destination, asset issuer and amount.
- [ ] **Simulated delivery.** In the [webhook exercise](https://stroopline.vercel.app/docs.html#delivery), retry an accepted event and compare it with an edited or delayed event. Expect one accepted delivery, one ignored duplicate and two rejections. This runs in the browser.

If a public provider is unavailable or Testnet has reset, keep that check open. The [saved summary](https://stroopline.vercel.app/example.html) documents the earlier run without checking current network state. See [live, simulated and planned features](../README.md#live-simulated--planned).

## Browser walkthrough

Open the [evidence center](https://stroopline.vercel.app/docs.html#proofs) for direct links to the incident snapshots, registry, test transactions and builds. If live checks stall, [check public endpoints](https://stroopline.vercel.app/docs.html#status) from your browser or use the saved example below.

1. On the [home page](https://stroopline.vercel.app/), switch between **Mainnet** and **Testnet** in the investigation modes section, see the **Public** and invitation-only **Enterprise** modes, and try **Change one stroop** (then restore the original). The disposable key signs a sample; both hash and signature checks fail on the edited copy.
2. [Open YieldBlox](https://stroopline.vercel.app/app.html#yieldblox). Replay eight accounts. In **Report**, review the executive summary, **Coverage and sources**, and the 17 ChangeNow payments with operation references. Preview and export the **support ticket** (TXT/Markdown/JSON) or **Movements CSV**, download PDF or HTML, and try **Compare with today**. In **Vote**, compare account age, other balances and the XDR with SLP-0006. **Watch** polls movements, freezes and released restrictions while open.
3. [Run the lab](https://stroopline.vercel.app/lab.html) without a wallet. Follow the Soroban confirmation, rejected spend, percentage bar and milestone timings. Choose **View report and ticket** in the same tab. After the payment lookup, **Report** should show **900 of 1,000 returned, 100 outstanding** at the simulated exchange. The closed registry case and the payment are separate observations.
4. Or open the [signed testnet sample](https://stroopline.vercel.app/app.html#example) in one click without running the lab (with an [offline summary](https://stroopline.vercel.app/example.html) if testnet is slow or reset). In **Check a case**, you can also look up `0ea2ffd054edc193a8717635772038fda03ec41bc73d1280101811af0151b000`, an earlier [case signed with a wallet](testnet.md#signed-with-a-wallet) on the original registry.

In the [Aquarius case](https://stroopline.vercel.app/app.html#aquarius), compare the NearIntents deposit of 236,626.4056416 XLM with the 143,116.6142139 XLM attributed to the incident under FIFO. Support can use the full amount to locate the deposit.

If public services are slow, use the saved examples and offline tests. [Operator guide](incident.md) covers the evidence, payment and freeze checks.

## Without a team login

- In **Report → Simulate a restriction**, switch between monitoring, the issuer and a validator vote. Compare funds attributed to the incident with other balances at risk. No restrictions are requested. Under **Share without identifiers**, inspect the separate unsigned summary.
- In the [team demo](https://stroopline.vercel.app/docs.html#workspace), link the simulated return and prepare a ticket. Expect 100 TESTUSD outstanding. Nothing leaves the demo.
- The API and webhook checks above run with local data. No workspace, ticket account or webhook receiver is required.

## On your computer

Optional integration review — open [Docs](https://stroopline.vercel.app/docs.html#api), choose an endpoint, inspect the payload and check the live OpenAPI routes without credentials. The [private pilot](enterprise.md) is independent of the public judging flow. A 401 at /usage without a Bearer token is expected.

Needs Node 22.18 or newer. No keys, no accounts, no `.env`.

| Command | What you should see |
|---|---|
| `npm ci` | It ends without errors |
| `npm run typecheck` and `npm run web:build` | TypeScript checks and Vite builds the five pages |
| `npm test` | Offline tests cover tracing, HTTP 504, wallet signatures, portable references, RPC disagreement, bridge identities, unfreeze detection, tickets, CSV safety and response metrics |
| `npm run test:web` | After building and installing the [browser](../AGENTS.md), the compiled pages, exports and evidence checks run across 320, 390, 980 and 1440 px, depending on the suite |
| `npm run trace yieldblox` | 48.1M XLM in three accounts frozen by the validators, 17 payments for ChangeNow, 0 unexplained |
| `npm run trace 869b6976c19eb51e41d266aa4b5945ad1a63719c8a4dc70e19e41181be898238` | A case from one transaction, read live. Use any other theft you know |
| `npm run case:save mercado-bitcoin mb.case.json` | A case file and its SHA-256 |
| `npm run case:verify mb.case.json` | The live ledger gives the same case. Change one digit and it fails |
| `npm run case:propose mb.case.json` | The draft for the validators, with the same setting as [SLP-0008](https://github.com/stellar/stellar-protocol/blob/master/limits/slp-0008.md) |
| `npm run watch mb.case.json` | Nothing new, every 20 seconds, until the money moves. Ctrl+C stops it |
| `npm run demo` | The whole theft on testnet, in about a minute, with every transaction |
| `npm run web` | The same web app, on your computer |

The contract needs Rust and Stellar CLI. On Linux, macOS or WSL, `cargo test --locked` in [`contracts/case-registry`](../contracts/case-registry) runs 15 tests, including 256 generated action sequences against an independent state model.

For a second-device check, download **Recovery bundle** after the lab and import it through **Check a case** in a fresh browser. Check the reporter, SAC, responder, timeline and 900/100 split in **Report**. Export PDF or HTML. The ledger replay and later receipts are separate checks.

To use it from an AI agent, see [`mcp`](../mcp).

## Check it without trusting us

- **Check the source in one click.** Open the [Stellar Expert record](https://api.stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM). Check that `validation.status` is `verified`, the repository is `OmarQV/Stroopline` and the commit begins with `510dcbb`. The lab now writes to the [verified instance](registry.md#stellar-expert-source-verification). The wallet example above remains on the [original registry](registry.md#original-lab-instance).
- **Reproduce the SEP-58 build.** After `npm ci`, run `node scripts/verify-sep58.ts` to check the [separate build](registry.md#reproduce-the-sep-58-build), its owner and the deployed code hash. Run `bash scripts/reproduce-sep58.sh` on Linux or WSL with Docker to compare a clean build against that hash.

- **Compare the original lab build.** With Rust 1.98.1 and Stellar CLI 30.1.0 in `contracts/case-registry`, both files should hash to `46bfd1f077694f831a81cd39a3277cb2cf5a8cc72717aafb8e432774f7d8e02b`.

  ```bash
  stellar contract build --locked
  sha256sum target/wasm32v1-none/release/case_registry.wasm
  stellar contract fetch --network testnet --id CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC --out-file deployed.wasm && sha256sum deployed.wasm
  ```

- **GitHub built it too.** Every push to `main` builds the contract on GitHub, compares it with the original deployment and signs a certificate of where it came from. With [GitHub CLI](https://cli.github.com), on the file you just fetched:

  ```bash
  gh attestation verify deployed.wasm --repo OmarQV/Stroopline
  ```

- **The vote is not our word.** [`proposal.test.ts`](../engine/test/proposal.test.ts) compares our setting with the two that validators voted on.
- **The limits we chose are measured.** [Stability](stability.md) repeats the three cases with fifteen combinations.
- **The amounts are the ledger's.** For each account it follows, the engine adds up every movement and compares the result with the balance on the ledger. In the three real cases the difference is 0 stroops.
- **The freeze is not our word.** `confirm_freeze` asks the asset contract if the account is frozen and stores that answer. Nobody can write it by hand.
- **The checker catches changes.** [`tamper.test.ts`](../engine/test/tamper.test.ts) alters case files and expects each one to be refused.

## Where to look in the code

| To see | Open |
|---|---|
| How stolen money is followed and balanced | [`engine/src/trace.ts`](../engine/src/trace.ts) |
| Who can act, and how sure that is | [`engine/src/actions.ts`](../engine/src/actions.ts) |
| How a theft is read from its transactions | [`engine/src/start.ts`](../engine/src/start.ts) |
| Payment checks and freeze review | [`recovery.ts`](../engine/src/recovery.ts), [`review.ts`](../engine/src/review.ts), [tests](../engine/test/review.test.ts) |
| Report, tickets, live compare and tamper sample | [`incident.ts`](../web/src/incident.ts), [`ticket.ts`](../web/src/ticket.ts), [`current.ts`](../web/src/current.ts), [`metrics.ts`](../web/src/metrics.ts), [`evidence.ts`](../web/src/evidence.ts) |
| How the vote is drafted | [`engine/src/proposal.ts`](../engine/src/proposal.ts), [`engine/src/vote.ts`](../engine/src/vote.ts) |
| How a case is repeated from the ledger | [`engine/src/recheck.ts`](../engine/src/recheck.ts) |
| How the contract confirms a freeze | [`contracts/case-registry/src/lib.rs`](../contracts/case-registry/src/lib.rs) |
| The ten steps of the live theft | [`demo/theft.ts`](../demo/theft.ts) |

## What is simulated

See the [feature status table](../README.md#live-simulated--planned) and [environment variables](../README.md#environment-variables) before attempting any optional operator checks.

- The live theft is staged, and our code plays the thief, the issuer and the exchange. The freeze, the refused payment and the clawback are real testnet transactions.
- The three real cases are only read. We did not take part in them, and no issuer has used Stroopline yet.

The rest is in [known limits](limits.md).

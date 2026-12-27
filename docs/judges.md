# Guide for judges

## Two minutes, nothing to install

1. Open [stroopline.vercel.app](https://stroopline.vercel.app/) and press **Try it live**. In about a minute, 1,000 test dollars are stolen, followed, frozen and returned on testnet. Each step links to its transaction.
2. Open [the YieldBlox case](https://stroopline.vercel.app/app.html#yieldblox): a real theft of February 2026, followed through eight accounts, with 0 unexplained. **Replay** shows the money in the order it moved, and any account can be chosen. Under **Vote** is the setting the validators voted on to freeze it, byte for byte.
3. Under **Watch**, press **Watch these accounts**: it looks at the live ledger every 20 seconds.
4. Under **Check a case**, at the side, paste this case number: `0ea2ffd054edc193a8717635772038fda03ec41bc73d1280101811af0151b000`. It is a case [signed by a person with their own wallet](testnet.md#signed-with-a-wallet).

## On your computer

Needs Node 22.18 or newer. No keys, no accounts, no `.env`.

| Command | What you should see |
|---|---|
| `npm install` | It ends without errors |
| `npm test` | 78 tests pass, offline |
| `npm run trace yieldblox` | 48.1M XLM in three accounts frozen by the validators, 17 memos for ChangeNow, 0 unexplained |
| `npm run trace 869b6976c19eb51e41d266aa4b5945ad1a63719c8a4dc70e19e41181be898238` | A case from one transaction, read live. Use any other theft you know |
| `npm run case:save mercado-bitcoin mb.case.json` | A case file and its SHA-256 |
| `npm run case:verify mb.case.json` | The live ledger gives the same case. Change one digit and it fails |
| `npm run case:propose mb.case.json` | The draft for the validators, with the same setting as [SLP-0008](https://github.com/stellar/stellar-protocol/blob/master/limits/slp-0008.md) |
| `npm run watch mb.case.json` | Nothing new, every 20 seconds, until the money moves. Ctrl+C stops it |
| `npm run demo` | The whole theft on testnet, in about a minute, with every transaction |
| `npm run web` | The same web app, on your computer |

The contract needs Rust and Stellar CLI, on Linux, macOS or WSL: `cargo test` in [`contracts/case-registry`](../contracts/case-registry) runs 14 tests.

To use it from an AI agent, see [`mcp`](../mcp).

## Check it without trusting us

- **The deployed contract is this code.** From `contracts/case-registry`, both commands give `46bfd1f077694f831a81cd39a3277cb2cf5a8cc72717aafb8e432774f7d8e02b`:

  ```bash
  stellar contract build --locked
  stellar contract fetch --network testnet --id CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC --out-file deployed.wasm && sha256sum deployed.wasm
  ```

- **GitHub built it too.** Every push to `main` builds the contract on GitHub, compares it with the deployed one and signs a certificate of where it came from. With [GitHub CLI](https://cli.github.com), on the file you just fetched:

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
| How the vote is drafted | [`engine/src/proposal.ts`](../engine/src/proposal.ts), [`engine/src/vote.ts`](../engine/src/vote.ts) |
| How a case is repeated from the ledger | [`engine/src/recheck.ts`](../engine/src/recheck.ts) |
| How the contract confirms a freeze | [`contracts/case-registry/src/lib.rs`](../contracts/case-registry/src/lib.rs) |
| The ten steps of the live theft | [`demo/theft.ts`](../demo/theft.ts) |

## What is simulated

- The live theft is staged, and our code plays the thief, the issuer and the exchange. The freeze, the refused payment and the clawback are real testnet transactions.
- The three real cases are only read. We did not take part in them, and no issuer has used Stroopline yet.

The rest is in [known limits](limits.md).

# Stroopline

**When money is stolen on Stellar, Stroopline shows where it is now, who can still stop it, and hands them a case they can check themselves.**

> **Status: in progress.** The engine works on two real incidents. The signed case, the contract and the web app are not built yet.
> Being built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (December 14–29, 2026).

## Who it is for

Support and compliance teams at wallets, anchors and small exchanges, and the asset issuers and services they need to reach.

## Try it

Needs Node 22.18 or newer. The engine has no runtime dependencies, so there is nothing to install.

```bash
npm test
npm run trace mercado-bitcoin
npm run trace yieldblox
```

Both cases run offline on [saved public data](fixtures). What the engine finds:

| | Mercado Bitcoin, 2 Nov 2026 | YieldBlox, 22 Feb 2026 |
|---|---|---|
| Accounts followed | 1 | 8 |
| Unexplained funds | 0 | 0 |
| Difference from the ledger | 0 stroops | 0 stroops |
| Where it is | Still in the first account. USDC and EURC are frozen, XLM is not | 48.1M XLM still in three accounts |
| Who received the rest | Nobody | ChangeNow (3.92M XLM, 17 memos) and Binance (3.61M XLM), among others |

## What it does

1. Follows reported funds from one account, using public ledger data. ✅
2. Balances every asset: received + converted in = held + delivered + converted out + fees + unexplained. ✅
3. Says who can act on each part, with the transactions and memos they need. Partly: the data is there, the report is not.
4. Exports a signed case that anyone can re-run and compare. Planned.
5. Records the case on Soroban, where a freeze is confirmed by asking the asset itself. Planned.

## Structure

| Folder | Contents |
|---|---|
| [`engine`](engine) | Tracing and balancing. Later, the case file and its verifier |
| [`fixtures`](fixtures) | Saved public data from two real 2026 incidents |
| [`scripts`](scripts) | Saves the fixtures. Later, testnet deployment and full demo |
| [`contracts/case-registry`](contracts/case-registry) | Soroban contract and its tests (not started) |
| [`web`](web) | Report, view and verify a case (not started) |
| [`docs`](docs) | Limits, testnet evidence and judge guide (not started) |

## Limits

- A case is a report, not an accusation. It blocks nothing.
- Mixed funds are split first in, first out. That is a convention, not proof of which coin moved.
- The trail stops at services, contracts, claimable balances, accounts with over 1,000 operations and after three hops. Each stop is listed with its reason.
- Freezing is the issuer's decision. Native XLM has no issuer and cannot be frozen that way.
- A signature proves control of a key, not ownership of the account.
- Mainnet is read-only. The contract is for testnet and is unaudited.

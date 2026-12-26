# Stroopline

**When money is stolen on Stellar, Stroopline shows where it is now, who can still stop it, and hands them a case they can check themselves.**

> **Status: in progress.** The engine follows two real incidents, says who can act, and writes cases that anyone can verify. The registry contract is [on testnet](https://stellar.expert/explorer/testnet/contract/CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC), and one button in the web app runs a whole theft against it.
> Being built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (December 14–29, 2026).

## Who it is for

Support and compliance teams at wallets, anchors and small exchanges, and the asset issuers and services they need to reach.

## Try it

**In the browser:** open [stroopline.vercel.app](https://stroopline.vercel.app/) and press **Try it live**. It stages a theft on testnet and gets the money back, in about a minute and without a wallet. The page is in English and Spanish.

**On your computer:** needs Node 22.18 or newer.

```bash
npm install
npm test
npm run trace mercado-bitcoin
npm run trace yieldblox
```

Both cases run offline on [saved public data](fixtures). Now write a case and check it as the person who receives it would. This reads the live network:

```bash
npm run case:save mercado-bitcoin mb.case.json
npm run case:verify mb.case.json
```

Change any digit in `mb.case.json` and verify it again: it fails.

### The web app

```bash
npm run web
```

It opens the two real cases, follows any account on mainnet, checks the case files people send you, and looks up cases in the registry. It has no server: everything runs in the page. Each dot you see is money: one test dollar in the live theft, a thousandth of the reported amount in a case.

### A whole theft on testnet

```bash
npm run demo
```

The same theft as the button, in the terminal. In about a minute, on the real network: 1,000 test dollars are stolen and moved, the case is built, signed and opened in the registry, the issuer freezes the account, the thief's next payment is refused, and 900 go back to the victim. Every account is created for the run and forgotten afterwards. Every step prints its transaction. If testnet fails halfway, run it again: it starts from zero.

To be the victim with your own wallet, use the second button of the web app. In the terminal, pass your testnet address, `npm run demo G...`, and sign in [Stellar Lab](https://lab.stellar.org). Either way you sign three transactions and one message, and the key never leaves your wallet.

[Contract, transactions and costs](docs/testnet.md), with one case signed by a person with their own wallet.

### From an AI agent

[`mcp`](mcp) is a local server that gives an agent four tools: follow a theft, save the case, check a case and look one up. It reads public data, asks for no key and signs nothing.

```bash
claude mcp add stroopline -- node /full/path/to/Stroopline/mcp/src/server.ts
```

[Other agents, and what it cannot do](mcp/README.md)

What the engine finds:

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
3. Says who can act on each part, with the transactions and memos they need. ✅
4. Exports a case that anyone can re-run and compare. ✅ The victim signs it with their own key or wallet.
5. Records the case on Soroban, where a freeze is confirmed by asking the asset itself. ✅ On testnet.

## Structure

| Folder | Contents |
|---|---|
| [`engine`](engine) | Tracing, balancing, who can act, the case file and its verifier |
| [`fixtures`](fixtures) | Saved public data from two real 2026 incidents |
| [`demo`](demo) | The staged theft on testnet and the calls to the registry. The terminal and the web share it |
| [`scripts`](scripts) | The demo in the terminal, and the script that saves the fixtures |
| [`contracts/case-registry`](contracts/case-registry) | Soroban contract and its tests |
| [`web`](web) | Live theft, tracing, case view and verifier, in the browser |
| [`mcp`](mcp) | The engine as tools for an AI agent |
| [`docs`](docs) | Contract and transactions on testnet |

## Limits

- A case is a report, not an accusation. It blocks nothing.
- Mixed funds are split first in, first out. That is a convention, not proof of which coin moved.
- The trail stops at services, contracts, claimable balances, accounts with over 1,000 operations and after three hops. Each stop is listed with its reason.
- Freezing is the issuer's decision. Native XLM has no issuer and cannot be frozen that way.
- A signature proves control of a key, not ownership of the account.
- Balances, freezes, labels and issuer powers can only be read as they are today. A case keeps what it saw, and verifying it lists what reads differently now.
- Labels come from the stellar.expert directory. We repeat them, we do not vouch for them.
- Public Horizon keeps one year of history. Older cases can still be checked against their hash and signature, but not repeated.
- Mainnet is read-only. The contract is for testnet and is unaudited.

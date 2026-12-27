# Stroopline

**When money is stolen on Stellar, Stroopline shows where it is now, who can still stop it, and hands them a case they can check themselves.**

**[Try it live](https://stroopline.vercel.app/)** · [Guide for judges](docs/judges.md) · [Contract on testnet](https://stellar.expert/explorer/testnet/contract/CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC) · [Known limits](docs/limits.md)

[![The first page: the money stolen from the Aquarius pools, account by account, and who can act](docs/first-page.jpg)](https://stroopline.vercel.app/)

It works today: it reads mainnet, and the registry runs on testnet. Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail), December 2026.

## Who it is for

Support and compliance teams at wallets, anchors and small exchanges, and the asset issuers and services they need to reach.

## How to run

**In the browser:** open [stroopline.vercel.app](https://stroopline.vercel.app/) and press **Try it live**. It stages a theft on testnet and gets the money back, in about a minute and without a wallet. The page is in English and Spanish, light or dark.

**On your computer:** needs Node 22.18 or newer.

```bash
npm install
npm test
npm run trace mercado-bitcoin
npm run trace yieldblox
```

Three real cases run offline on [saved public data](fixtures): `mercado-bitcoin`, `yieldblox` and `aquarius`. To follow another theft, give its transactions instead of a name.

Now write a case and check it as the person who receives it would. Checking reads the live network:

```bash
npm run case:save mercado-bitcoin mb.case.json
npm run case:verify mb.case.json
```

Change any digit in `mb.case.json` and verify it again: it fails.

With the same file, draft the proposal to freeze by a vote of the validators, or wait for the money to move:

```bash
npm run case:propose mb.case.json
npm run watch mb.case.json
```

### The web app

```bash
npm run web
```

[The map](https://stroopline.vercel.app/app.html) draws the three real cases as accounts and replays the money in the order it moved. It follows a theft from its transactions, watches the accounts that hold the money, checks the case files people send you, and looks up cases in the registry. The live theft has [a page of its own](https://stroopline.vercel.app/lab.html), where each dot is one test dollar. There is no server: everything runs in the page.

### A whole theft on testnet

```bash
npm run demo
```

The same theft as the button, in the terminal. In about a minute, on the real network: 1,000 test dollars are stolen and moved, the case is built, signed and opened in the registry, the issuer freezes the account, the thief's next payment is refused, and 900 go back to the victim. Every account is created for the run and forgotten afterwards. Every step prints its transaction. If testnet fails halfway, run it again: it starts from zero.

To be the victim with your own wallet, use the second button of that page of the web app. In the terminal, pass your testnet address, `npm run demo G...`, and sign in [Stellar Lab](https://lab.stellar.org). Either way you sign three transactions and one message, and the key never leaves your wallet.

[Contract, transactions and costs](docs/testnet.md), with one case signed by a person with their own wallet.

### From an AI agent

[`mcp`](mcp) is a local server that gives an agent six tools: follow a theft, draft a freeze by vote, see if the money moved, save the case, check a case and look one up. It reads public data, asks for no key and signs nothing.

```bash
claude mcp add stroopline -- node /full/path/to/Stroopline/mcp/src/server.ts
```

[Other agents, and what it cannot do](mcp/README.md)

## Three real cases

What the engine finds:

| | Mercado Bitcoin, 2 Nov 2026 | YieldBlox, 22 Feb 2026 | Aquarius pools, 6 Dec 2026 |
|---|---|---|---|
| Accounts followed | 1 | 8 | 1 |
| Unexplained funds | 0 | 0 | 0 |
| Difference from the ledger | 0 stroops | 0 stroops | 0 stroops |
| Where it is | Still in the first account. Circle froze the USDC and EURC, and the validators the XLM | 48.1M XLM in three accounts, frozen by the validators | It all left as XLM |
| Who received the rest | Nobody | ChangeNow (3.92M XLM, 17 memos) and Binance (3.61M XLM), among others | NearIntents and Changelly, and three accounts without a public name |

**XLM has no issuer, but Stellar's validators can freeze it by a vote** ([CAP-77](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0077.md)). They did it for the first two thefts. From public data alone, Stroopline writes the same network setting they voted on, byte for byte: [SLP-0006](https://github.com/stellar/stellar-protocol/blob/master/limits/slp-0006.md) for YieldBlox and [SLP-0008](https://github.com/stellar/stellar-protocol/blob/master/limits/slp-0008.md) for Mercado Bitcoin. [A test](engine/test/proposal.test.ts) compares them.

In the third, it finds one payment of 236,626.4 XLM to NearIntents, with its memo. [The team that was robbed](https://x.com/ultrastellar/status/2131078621083419090) says that NEAR froze a swap of 236,626 XLM.

## What it does

1. Follows reported funds from the transactions that took them, also through trades inside contracts, using public ledger data. ✅
2. Balances every asset: received + converted in = held + delivered + converted out + fees + unexplained. ✅
3. Says who can act on each part, how long the money took to get there, and the transactions and memos they need. ✅
4. Drafts the freeze by vote where no issuer can act. A person has to finish and defend it. ✅
5. Watches the accounts that hold the money and says when it moves. ✅
6. Exports a case that anyone can re-run and compare. ✅ The victim signs it with their own key or wallet.
7. Records the case on Soroban, where a freeze is confirmed by asking the asset itself. ✅ On testnet.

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

- A case is a report, not an accusation. It blocks nothing.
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

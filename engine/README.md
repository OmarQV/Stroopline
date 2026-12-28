# engine

TypeScript library. Its only runtime dependency is the Stellar SDK, used for addresses, XDR and signatures. Runs in Node and in the browser.

| File | Job |
|---|---|
| `src/amounts.ts` | Amounts as integer stroops |
| `src/source.ts` | Reads account histories from Horizon or from a fixture |
| `src/start.ts` | Turns the transactions of a theft into the question that starts a case |
| `src/movements.ts` | Turns Horizon records into balance changes, and finds trades inside contracts. |
| `src/trace.ts` | Follows reported funds, first in first out, and balances them |
| `src/services.ts` | Spots unlabelled accounts that are paid like a service |
| `src/issuers.ts` | Reads what each issuer can freeze or claw back |
| `src/vote.ts` | Reads what the validators froze, and writes the setting they vote on (CAP-77) |
| `src/actions.ts` | Says who can act on each part, and how sure that is |
| `src/review.ts` | Creation evidence, earlier operations and contract data key matches |
| `src/recovery.ts` | Direct later receipts, operation deduplication and outstanding amounts by asset |
| `src/proposal.ts` | Drafts the freeze by vote |
| `src/clock.ts` | How long the money took to arrive |
| `src/watch.ts` | Says what changed in the accounts that hold the money |
| `src/case.ts`, `src/hash.ts` | The case, its only text form and its SHA-256 |
| `src/file.ts` | Writes case files and strictly reads them |
| `src/sign.ts`, `src/verify.ts` | SEP-53 signature of the hash, and the offline check of a file |
| `src/recheck.ts` | Repeats a case from the ledger |
| `src/report.ts` | Prints a case in the terminal |
| `src/cli.ts` | `npm run trace`, `case:save`, `case:verify`, `case:propose` and `watch` |

Version 3 (engine 0.3.0) includes the review in the canonical case. Version 2 replays without these fields. References in service requests derive from signed movements. Later receipts are independent of both formats. [Review policy and operator steps](../docs/incident.md).

## How it checks itself

- `received + converted in = held + delivered + converted out + fees + unexplained`, per asset. It throws if this does not hold.
- For each followed account it adds up every movement and compares the result with the balance on the ledger.
- If the ledger shows less than expected, the gap is reported as unexplained, never as held.

Every trace ends at one ledger. Later activity does not change it, so another person can repeat it on another day.

## What verifying a case means

1. **Contents:** the hash is computed again. It covers the whole case.
2. **Signature:** checked against that hash, and compared with the accounts that lost the money.
3. **Ledger:** the case is rebuilt from public data and compared field by field. Any difference means the case is wrong.
4. **Today:** balances, freezes including contract keys, labels and issuer powers may have changed since. These are listed apart, because the ledger cannot prove how they were.

Assets are identified by code and issuer, so a fake "USDC" is never mixed with the real one.

Not read yet: liquidity pool deposits and withdrawals, and clawbacks of claimable balances. If one appears, the trace lists it.

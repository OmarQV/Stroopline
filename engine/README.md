# engine

TypeScript library. Its only runtime dependency is the Stellar SDK, used for addresses and signatures. Runs in Node and is written to run in the browser.

| File | Job |
|---|---|
| `src/amounts.ts` | Amounts as integer stroops |
| `src/source.ts` | Reads account histories from Horizon or from a fixture |
| `src/movements.ts` | Turns Horizon records into balance changes. The only file that knows their shape |
| `src/trace.ts` | Follows reported funds, first in first out, and balances them |
| `src/cli.ts` | `npm run trace <case>`; add `-- --live` to read the network |

## How it checks itself

- `received + converted in = held + delivered + converted out + fees + unexplained`, per asset. It throws if this does not hold.
- For each followed account it adds up every movement and compares the result with the balance on the ledger.
- If the ledger shows less than expected, the gap is reported as unexplained, never as held.

Every trace ends at one ledger. Later activity does not change it, so another person can repeat it on another day.

Assets are identified by code and issuer, so a fake "USDC" is never mixed with the real one.

Not read yet: liquidity pool deposits and withdrawals, and clawbacks of claimable balances. If one appears, the trace lists it.

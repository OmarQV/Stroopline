# Stability

A case depends on two limits that we chose: it follows the money for 3 hops, and it does not follow a part smaller than 1/1000 of the reported money. This repeats the three real cases with other limits, on the live network, on 27 December 2026. `npm run stability` does it again.

- **Mercado Bitcoin and Aquarius:** the result is the same in all fifteen combinations. That money went through one account.
- **YieldBlox:** with our limits or wider ones the result does not change. With only 1 hop, or ignoring everything under 1/100, it misses the third account, which holds 500,006.5 XLM. That is the one the validators froze too.
- **Unexplained:** 0 stroops in the 45 runs. What is not followed is counted as delivered, never lost.

The last column compares the accounts a vote would freeze with the ones our limits give.

### Mercado Bitcoin, 2 November 2026

Up to ledger 66215461.

| Hops | Ignores under | Accounts | Still held, XLM | Delivered, XLM | Unexplained | Accounts holding XLM |
|---|---|---|---|---|---|---|
| 1 | 1/100 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 1 | 1/1000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 1 | 1/10000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 2 | 1/100 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 2 | 1/1000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 2 | 1/10000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 3 | 1/100 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 3 | 1/1000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 3 | 1/10000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 4 | 1/100 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 4 | 1/1000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 4 | 1/10000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 5 | 1/100 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 5 | 1/1000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |
| 5 | 1/10000 | 1 | 6,712,500.0000700 | 0.0000000 | 0 | 1, the same |

### YieldBlox pool, 22 February 2026

Up to ledger 66215462.

| Hops | Ignores under | Accounts | Still held, XLM | Delivered, XLM | Unexplained | Accounts holding XLM |
|---|---|---|---|---|---|---|
| 1 | 1/100 | 3 | 47,569,081.2462919 | 11,680,214.8950867 | 0 | 2, different |
| 1 | 1/1000 | 3 | 47,569,081.2462919 | 11,680,214.8950867 | 0 | 2, different |
| 1 | 1/10000 | 3 | 47,569,081.2462919 | 11,680,214.8950867 | 0 | 2, different |
| 2 | 1/100 | 5 | 47,569,081.2462919 | 9,681,232.8736532 | 0 | 2, different |
| 2 | 1/1000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 2 | 1/10000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 3 | 1/100 | 5 | 47,569,081.2462919 | 9,681,232.8736532 | 0 | 2, different |
| 3 | 1/1000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 3 | 1/10000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 4 | 1/100 | 5 | 47,569,081.2462919 | 9,681,232.8736532 | 0 | 2, different |
| 4 | 1/1000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 4 | 1/10000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 5 | 1/100 | 5 | 47,569,081.2462919 | 9,681,232.8736532 | 0 | 2, different |
| 5 | 1/1000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |
| 5 | 1/10000 | 8 | 48,069,094.2461119 | 8,180,293.5753691 | 0 | 3, the same |

### Aquarius pools, 6 December 2026

Up to ledger 66215465.

| Hops | Ignores under | Accounts | Still held, XLM | Delivered, XLM | Unexplained | Accounts holding XLM |
|---|---|---|---|---|---|---|
| 1 | 1/100 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 1 | 1/1000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 1 | 1/10000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 2 | 1/100 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 2 | 1/1000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 2 | 1/10000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 3 | 1/100 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 3 | 1/1000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 3 | 1/10000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 4 | 1/100 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 4 | 1/1000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 4 | 1/10000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 5 | 1/100 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 5 | 1/1000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |
| 5 | 1/10000 | 1 | 0.0000000 | 633,950.9497912 | 0 | 0, the same |

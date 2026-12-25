# fixtures

Public Horizon mainnet data and stellar.expert directory labels for two real incidents, saved on 24 December 2026 so that tests and the demo do not depend on the network.

| File | Contents |
|---|---|
| `cases.json` | Victim, first receiver, start time and public source for each case |
| `mercado-bitcoin.json` | 1 account |
| `yieldblox.json` | 10 accounts, two of them too busy to read |

Only the fields the engine uses, plus their context, are kept: signatures and XDR are removed. `npm run fixtures` saves them again, but public Horizon keeps one year of history, so the YieldBlox data stops being available in February 2027.

# fixtures

Public Horizon mainnet data and stellar.expert directory labels for three real incidents, saved on 25 and 27 December 2026 so that tests and the demo do not depend on the network.

| File | Contents |
|---|---|
| `cases.json` | Victims, first receiver, start time and public source for each case, and the setting that validators voted on |
| `mercado-bitcoin.json` | 1 account |
| `yieldblox.json` | 9 accounts, one of them too busy to read |
| `aquarius.json` | 1 account. The money left through a contract and five other accounts |

The issuers of the assets involved are saved too. `frozenByVote` is the list of accounts frozen by the validators, read from the network settings on 27 December and unchanged since 2 November. Each file covers the ledger up to its `ledger` field. Only the fields the engine uses, plus their context, are kept: signatures and XDR are removed. `npm run fixtures` saves them again, but public Horizon keeps one year of history, so the YieldBlox data stops being available in February 2027.

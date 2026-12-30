# Known limits

## What the evaluation page records

The [checklist](https://stroopline.vercel.app/docs.html#proofs) counts manual marks in the current tab. Marking a row does not run a check, certify an incident or send a result. Opening the signed report can query public Stellar services. The [saved result](https://stroopline.vercel.app/example.html) is static. If a receipt is unavailable, leave live recovery unconfirmed. The [feature table](../README.md#live-simulated--planned) separates those examples from private integrations.

## What a case means

- A case is a report, not an accusation. It does not say who is behind an account, and it blocks nothing.
- It starts from the transactions of one receiver. If a theft paid several accounts, open one case for each.
- When stolen and other money share an account, it is split first in, first out. That is a convention, not proof of which coin moved.
- A signature proves control of a key, not ownership. Whoever stole the key could sign too.
- Labels come from the stellar.expert directory. We repeat them, we do not vouch for them.
- An account without a label that receives payments with three or more different memos is shown as a possible service. That is a pattern, not a fact.

## Where the trail stops

Each stop is listed with its amount and its reason:

- at a labelled service, or an account that asks for memos
- at contracts, claimable balances and the issuer of the asset
- after three hops or 40 accounts
- at accounts with more than 1,000 operations
- when less than a thousandth of the reported money arrives

Liquidity pool deposits and withdrawals, and clawbacks of claimable balances, are not read. If one appears, the case names it.

Inside a contract, one asset that goes in and another that comes out in the same operation is read as a trade, and the trail goes on. So:

- a deposit and a loan in one operation also look like a trade
- the same asset going through a contract to another account is not followed: it stops at the contract
- tokens that live only in contracts are not seen. In the Aquarius theft, BTC, ETH and SOL were taken too, and that part is not in the case

It follows Stellar only. If the money leaves through a bridge or an exchange, the case ends at the door and says which payments to ask about.

## What public data allows

- Balances, freezes, labels and issuer powers can only be read as they are today. A case keeps what it saw, and checking it lists what reads differently now.
- Public Horizon keeps one year of history. Older cases can still be checked against their hash and signature, but not repeated. YieldBlox stops being repeatable from the network in February 2027. Its saved data stays here.
- [How much the result depends on our limits](stability.md) is measured: with fewer hops, or ignoring more, YieldBlox misses an account.
- A long case is slow. YieldBlox follows eight accounts and takes 15 to 20 seconds live.

## Freezing

- Only an issuer that allows it can freeze its asset, and it is their decision.
- XLM has no issuer. Stellar's validators can freeze an account by a vote (CAP-77). It is exceptional, enough of them have to agree on the same setting, and they did it twice in 2026, for millions of XLM. Our draft makes nobody vote.
- The draft lists the accounts where no issuer can act and at least a thousandth of the money is left. It leaves out services. A person has to check it, because a wrong freeze stops everything in that account.
- The list of what the validators froze comes from one of three public servers. For contracts identified in the trace, the engine matches CAP-77 contract data entries by address and reports their durability and key XDR. This does not establish the effect on a particular function, balance or payment. Snapshot coverage depends on the recorded data.
- Automatic drafting also excludes accounts without a recorded creation and those at least 30 days old at the first reported transfer. This is a review policy. Counts cover available earlier operations only. Young accounts can also be shared. The exposure estimate covers traced balances, not every asset or the ownership of other funds.
- Watching works while the page or the program is open, and looks every 20 seconds. It reports outgoing movements, new freezes and released restrictions (restored issuer authorization or removal from CAP-77), keeping the last observed state if a lookup fails. Browser notifications are optional and background tabs may pause. It warns, it does not stop anything.
- **Compare with today** reads current balances and restrictions separately from the signed case. A lower balance does not prove repayment.
- Nobody has to answer a case. We have not tested this with a real issuer.

## Returns and evidence

- Read the [operator guide](incident.md) before sharing a report. The downloadable HTML is a summary. Verify the case JSON and the payment references separately.
- A linked receipt shows a later payment in the original asset to a reported victim. It cannot establish intent. The tracker excludes indirect transfers, swaps and unrelated assets. It groups original amounts by asset across victims.
- The browser remembers edits within the tab. Transfer the recovery bundle before closing it. Later references are unsigned and can be omitted or replaced. Reopening checks payments on the network, not intent or completeness. The browser has no shared case database or webhook service.
- The optional [Telegram monitor](telegram.md) polls the Testnet account payments endpoint for a single private operator. It does not read browser cases, track CAP-77 changes, or guarantee continuous delivery. Project pauses, Testnet resets and provider outages can interrupt service.
- Version 2 files retain their original hash and replay format. Trace again to obtain the version 3 review fields and an eligible draft.

## The registry contract

- Testnet only, and not audited.
- Anyone can open a case about any account. It records who reported and when, not that the report is true.
- The reporter chooses a contract and responder. The registry itself allows arbitrary addresses. The app and MCP independently derive the reserved asset address from code, issuer and network. A standalone lookup uses the contract name only as a candidate. Even a verified address does not establish brand identity, ownership or the truth of a report.
- A freeze can be undone later. The record says what the asset answered at that moment.
- Records are kept for 120 days after the last write, and can be restored after that.

## The web app

- Signing needs the Varial (Freighter) extension on a computer. Everything else works without a wallet. A manual Chrome test with Varial completed all ten steps on the verified testnet registry. Each run uses a distinct TESTUSD issuer. Match the issuer shown in the result before comparing balances.
- [Support integrations](tickets.md) are optional. A Linear draft shares a partial reference. The local Zendesk command needs an authorized agent and a separate send confirmation. Neither export verifies a service's identity.
- [Enterprise](enterprise.md) is invitation-only. Verification sends the original file to the API. Saving gives every workspace member access to the evidence. Case storage, keys and activity are scoped to one organization. Pilot quotas and manual retention apply. Only Testnet payment activity is monitored. Signed webhook delivery requires an approved destination. Billing, remote MCP, automated ticket synchronization and guaranteed availability are outside the pilot.
- The **Optional usability timer** runs locally in memory for voluntary evaluation and uploads nothing.
- Tested in Chrome. Not tested in Safari or on a physical phone.
- The live theft uses the public testnet, which is sometimes slow and is reset a few times a year. An offline static summary (`example.html`) and a signed testnet sample (`lab.recovery.json`) are bundled for reference.

## The MCP server

- The amounts are exact, but the agent writes the answer. Check the case file before you send anything.
- Memos and names are written by strangers and reach the agent as text. The server tells it to treat them as data. That lowers the risk, it does not remove it.
- A case that was not saved is forgotten when the server closes.

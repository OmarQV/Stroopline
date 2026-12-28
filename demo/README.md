# demo

A theft staged on testnet, from the stolen payment to the money back. The terminal and the web app run this same code.

| File | Job |
|---|---|
| `theft.ts` | The ten steps, one event at a time. It stops at the first thing that is not as expected |
| `registry.ts` | Calls the deployed case registry |
| `signed.ts` | Checks the transaction body, test network, source and wallet signature before submission |
| `testnet.ts` | Builds, signs and sends transactions. Only knows testnet |

Whoever plays the victim signs three transactions and one message, and nobody else has to sign those.

Of 1,000 test dollars, 900 return and 100 reach a simulated service. The browser passes the return transaction hash to the [report](../docs/incident.md). The JSON signed before that payment stays unchanged. See [testnet receipts](../docs/testnet.md).

The CLI writes a second file ending in `.recovery.json`. Import it into the browser to recheck the receipt and registry record. The optional terminal wallet flow stops if a different transaction lands with the same sequence, even if Lab simulated it again. Inspect the ledger before retrying.

## Horizon timeouts

After HTTP 504, the lab looks up the signed transaction by hash. A confirmed transaction advances the current run. A missing record after five checks permits resubmission of the same signed transaction, up to three submissions total. A recorded failure stops the run. If confirmation remains unavailable, the lab displays the transaction hash for review. Keep the page open during these checks.

# demo

A theft staged on testnet, from the stolen payment to the money back. The terminal and the web app run this same code.

| File | Job |
|---|---|
| `theft.ts` | The ten steps, one event at a time. It stops at the first thing that is not as expected |
| `registry.ts` | Calls the deployed case registry |
| `testnet.ts` | Builds, signs and sends transactions. Only knows testnet |

Whoever plays the victim signs three transactions and one message, and nobody else has to sign those.

Of 1,000 test dollars, 900 return and 100 reach a simulated service. The browser passes the return transaction hash to the [report](../docs/incident.md). The JSON signed before that payment stays unchanged. See [testnet receipts](../docs/testnet.md).

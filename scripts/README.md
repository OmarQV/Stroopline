# scripts

| File | Job |
|---|---|
| `demo.ts` | `npm run demo`: a whole theft on testnet, from the stolen payment to the money back. It stops at the first thing that is not as expected |
| `../demo/testnet.ts` | Builds, signs and sends transactions. Only knows testnet |
| `../demo/registry.ts` | Calls the deployed case registry |
| `wallet.ts` | Lets a person sign with their own wallet through Stellar Lab |
| `save-fixtures.ts` | `npm run fixtures`: saves the public data behind each case |

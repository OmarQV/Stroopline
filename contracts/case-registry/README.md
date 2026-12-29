# case-registry

Soroban contract that keeps a public record of a case: which file, which account, and when each thing happened. It holds no funds and blocks nobody.

| Function | Who signs | What it does |
|---|---|---|
| `open(reporter, case_hash, asset, account, responder)` | `reporter` | Records the case and returns its id. Fails if the account is already frozen |
| `acknowledge(case_id)` | `responder` | Records when the responder saw it |
| `confirm_freeze(case_id)` | Nobody | Asks the asset if the account is frozen. Only then records it, with the balance held |
| `close(case_id)` | `reporter` | Closes or withdraws the case. The record stays |
| `get(case_id)` | Nobody | Returns the case |

Nobody can declare a freeze: `confirm_freeze` calls `authorized()` on the asset contract and stores that answer. The time from `opened_at` to `freeze_confirmed_at` is the longest the freeze can have taken, because it happened before someone confirmed it.

## Before you trust a case

The reporter selects the responder. Acknowledgement proves that address authorized the call. The [reader](../../demo/registry.ts) checks whether the responder matches the issuer and derives the Stellar asset address separately. The contract accepts reports about arbitrary assets. The client checks do not change the deployed Wasm.

- **Check the asset address.** Any contract can answer `authorized()`. Compute the address from the asset code and issuer, and compare.
- **Look at `frozen_amount`.** Zero means the money had already left the account.
- **The reporter only proves it holds its own key.** The contract does not check that the report is true.
- **A freeze can be undone later.** The record says what the asset answered at that time.
- Not audited. It runs [on testnet](https://stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM) only.

The [testnet deployment record](../../docs/registry.md) lists the original lab instance, the reproducible SEP-58 build and the [current lab build verified by Stellar Expert](../../docs/registry.md#stellar-expert-source-verification). There is no upgrade entry point. Each deployment has separate storage.

## Build and test

Needs Rust with the `wasm32v1-none` target, on Linux, macOS or WSL.

```bash
cd contracts/case-registry
cargo test
stellar contract build
```

The tests use Stellar's own asset contract, not a mock.

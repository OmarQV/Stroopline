# scripts

| File | Job |
|---|---|
| `demo.ts` | `npm run demo`: runs the theft of [`demo`](../demo) in the terminal |
| `wallet.ts` | Lets a person sign with their own wallet through Stellar Lab |
| `save-fixtures.ts` | `npm run fixtures`: saves the public data behind each case |
| `verify-sep58.ts` | `node scripts/verify-sep58.ts` checks the parallel testnet instance and its deployed code. Only `--demo` writes a new disposable test case. |
| `reproduce-sep58.sh` | `bash scripts/reproduce-sep58.sh` rebuilds the pinned source in Docker on Linux or WSL and verifies the resulting WASM. |
| `registry-preview.ts` | Maintainer tool for the original registration after a network reset. The [current registrations](../docs/registry.md) are already confirmed. |

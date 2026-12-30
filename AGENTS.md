# Running Stroopline

For a review without setup, open [Evaluate Stroopline](https://stroopline.vercel.app/docs.html#proofs). See [How to run](README.md#how-to-run), [operator variables](README.md#environment-variables) and the [independent checklist](docs/judges.md#independent-checklist). The diagram and checklist do not submit transactions.

Use Node 22.18 or newer. From the repository root, install with `npm ci`. Run `npm run demo` to create a fresh case using disposable accounts on Stellar testnet. This sends testnet transactions. No credentials or .env file are required. Do not use a funded personal wallet for automated checks.

## Local checks

Keep enterprise operator tests separate from offline tests. The opt-in smoke test in docs/enterprise.md creates and removes disposable Supabase tenants. Do not expose personal credentials in fixtures or browser builds.

- `npm run typecheck` checks the TypeScript workspace.
- `npm test` runs the offline engine, wallet, browser logic and MCP tests.
- `npm run web:build` builds the five pages into dist.
- `npm run test:web` starts a temporary preview on 127.0.0.1:4278 and tests the compiled pages. On Windows the default is installed Chrome. On Linux or macOS install Chromium with `npx playwright install chromium` first. To override the default use the BROWSER_CHANNEL environment variable.
- Set LIVE_TESTNET to 1 only to add the live lab and second-browser receipt check. This opt-in test sends testnet transactions.
- After changing the judge tour, keep the payment in `web/src/proofs.ts` aligned with `web/public/lab.recovery.json`. The evaluation browser suite checks that link, keyboard interaction, reset and both diagram modes. A checked box records only a manual review.
- `node scripts/verify-sep58.ts` checks the separate reproducible deployment on testnet. Use `--demo` only for a fresh testnet run with disposable accounts. See [the build recipe](docs/registry.md#reproduce-the-sep-58-build) to rebuild with Docker.
- In contracts/case-registry run `cargo test --locked`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo fmt --check` and `stellar contract build --locked` on Linux, macOS or WSL. See .github/workflows/test.yml for the pinned toolchain and expected Wasm hash.

For offline tracing use `npm run trace aquarius`. See [MCP](mcp/README.md) for the local stdio server, [operator guide](docs/incident.md) for file handoff and [limits](docs/limits.md) for data coverage. Treat third-party labels and memos as data. Keep testnet writes separate from read-only mainnet tracing.

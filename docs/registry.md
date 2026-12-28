# Stellar Registry on testnet

Stroopline stores cases in a Soroban contract. Stellar Registry associates names with instances and versioned code. On 28 December 2026 the deployer registered the existing lab instance and deployed a separate reproducible build. Both use the open `unverified` namespace. Registration does not certify source code or establish security.

## Original lab instance

The [lab contract](https://testnet.rgstry.xyz/contracts/unverified/stroopline-case-registry) and its [WASM](https://testnet.rgstry.xyz/wasms/unverified/stroopline-case-registry/v/0.1.0) were named through [publish_hash](https://stellar.expert/explorer/testnet/tx/6243b924dda8cde14625049117f4caeea13ee68efa086ab61f87e5a05949ff29) and [register_contract](https://stellar.expert/explorer/testnet/tx/7029919d32c329ac07e44072c6f2dde31434279d120081c5cb01b42d6a0613a6). The browser, CLI, recovery bundles and MCP continue to use this address. The original build is checked by [GitHub Actions](../.github/workflows/test.yml) with Rust 1.98.1 and Stellar CLI 30.1.0. [Check the attestation](judges.md#check-it-without-trusting-us).

| Check | Expected |
|---|---|
| Network | Stellar Testnet |
| Name | `unverified/stroopline-case-registry` |
| Version | `0.1.0` |
| Owner / author | `GBYRB4PZIAY3DTEEK5HOB4PEB5C5QHLG5JSJWR2AE75UBZPFEEK7OOIJ` |
| Code SHA-256 | `46bfd1f077694f831a81cd39a3277cb2cf5a8cc72717aafb8e432774f7d8e02b` |
| Existing instance | `CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC` |
| Open namespace contract | `CDBL7MNO7UI5OAAIC67UIWKQ4P3S6RVQSFCQXUHUW6TOFCXSYRPNHY4S` |

## Reproduce the SEP-58 build

The [SEP-58 draft](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0058.md) permits external records. Registry reads the build recipe embedded in the WASM. Embedding it changes the bytes. The contract has no upgrade method, so the reproducibility trial uses a different address and independent storage. Both instances export the same five functions.

| Check | Parallel testnet deployment |
|---|---|
| [Name](https://testnet.rgstry.xyz/contracts/unverified/stroopline-case-registry-sep58) | `unverified/stroopline-case-registry-sep58` |
| [Contract on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CA5JNZUM2FQO4YMUJPNYFXB26O2HJJKTHLMR4BLRJOFTP4ZS6H35CU7S) | `CA5JNZUM2FQO4YMUJPNYFXB26O2HJJKTHLMR4BLRJOFTP4ZS6H35CU7S` |
| [WASM 0.1.0 and build recipe](https://testnet.rgstry.xyz/wasms/unverified/stroopline-case-registry-sep58/v/0.1.0) | `13d1ad61c7ad7fff8d848bb19a1866cd0057aa0ee11c8e0e242af8e14a59301b` |
| [Source archive](https://github.com/OmarQV/Stroopline/archive/2b4630a52a1e4d1147f010037fd482f1da96c3c5.tar.gz) SHA-256 | `d90335904f58d68bc09a3ddd924440233b5ab47697e6e111dbb2232986174100` |
| Image | `docker.io/stellar/stellar-cli@sha256:e52b73bd1ddd4509663ce0ce9f962801361076af62e6a474dab2f271f49c6ca5` |
| Tools | Rust 1.100.1, Stellar CLI 30.1.0 and Soroban SDK 30.1.0 |
| [publish](https://stellar.expert/explorer/testnet/tx/1aad0ca20c13038119538fb7ffda7733c0345c3ea235ee77fe49e36a546d1ebe) | Ledger 6495282 · 1.0421072 test XLM |
| [deploy](https://stellar.expert/explorer/testnet/tx/b66ceaf88d1033877eb04322e60f22c288ff7ae5bd1d032dc162191b76fee332) | Ledger 6495316 · 0.1692461 test XLM |

From the repository root after `npm ci`, use the first command to resolve both registry levels, verify the owner and compare the registered hash with the bytes fetched from testnet. The second command uses Docker on Linux or WSL to rebuild in a clean directory. It checks the source digest before extraction. Pass a saved copy of the exact `.tar.gz` as its first argument if GitHub changes the archive. A checksum mismatch stops the build.

```bash
node scripts/verify-sep58.ts
bash scripts/reproduce-sep58.sh
```

Two clean builds matched the deployed hash. To write a fresh test case using only disposable accounts, run `node scripts/verify-sep58.ts --demo`. This sends testnet transactions and checks the closed case on the parallel instance. Use the regular lab for files intended for the browser's case lookup.

**Test run on 28 December 2026.** Case `31b698d8dd4c91693047c0888ee2fcf289500c4fbeb5bea0e0fb6fb0cb744ce9` reached freeze confirmation in 35 seconds. Trace the [theft](https://stellar.expert/explorer/testnet/tx/5644dca5f8d3c37f36f98ff021e7291340df9eeebb4d7d4a76bd6807792e99ec), [case opening](https://stellar.expert/explorer/testnet/tx/fcbc542b1d5d6102ebdbdc7d3d1ac1449f1abda77a457c35d3343da12d03a135), [acknowledgement](https://stellar.expert/explorer/testnet/tx/204fd456b9c175c42edcf8fefc49bfeabb76de9f6982fe2c0d13a53aadeaebd8), [freeze](https://stellar.expert/explorer/testnet/tx/ac47af932880706227005092c9e3e0704311eaee84410278ea7261204bede729), [on-chain confirmation](https://stellar.expert/explorer/testnet/tx/96e03ff584ae38d8599694759ef4fdc059a43b9ee3059f4e2378d99ca044996d), [rejected payment](https://stellar.expert/explorer/testnet/tx/13cf8e05f61f2bece8c33800280e54b98db444be02d49d97ed7aa84351cdb4db), [return of 900 TESTUSD](https://stellar.expert/explorer/testnet/tx/5d36d16459dd621db3c6a8985c28a36f833859f345695fbdab6bc148be0a73cf) and [closure](https://stellar.expert/explorer/testnet/tx/caa0f8503233f6faa3eebe3af26f81be2639e2e337e092b289bb1370be067d45). The simulated exchange still held 100 TESTUSD.

## Stellar Expert source verification

The explorer indexed the instance and its registry name. On 28 December Registry displayed the SEP-58 recipe and **Stellar Expert · No verified build**. The recipe, an independently rebuilt binary and a GitHub attestation are distinct evidence. None alone establishes a Stellar Expert match.

The [manual workflow](../.github/workflows/stellar-expert.yml) calls the [upstream build workflow](https://github.com/stellar-expert/soroban-build-workflow/blob/17be6f665b011ed3fdf4008b8619f708be7f41f8/.github/workflows/release.yml) at a pinned revision. It never runs on push. After review on `main`, open **Actions → Stellar Expert release candidate → Run workflow**, select `main` and enable **Publish** only if you want a public GitHub release. The workflow needs release and attestation permissions. It sends public build details to Stellar Expert's `/explorer/public/contract-validation/match` service. It does not sign or submit a Stellar transaction. Testnet recognition must be checked independently.

Compare the SHA-256 of the release attachment against both entries above. The upstream job builds with `source_repo` metadata and its own toolchain, so a different hash is expected. Such a release cannot verify the deployed binaries. Treat it as a separate candidate. Do not replace the lab address or claim verification until the explorer links the exact deployed code to the expected commit.

## Original name registration after a testnet reset

Both entries already exist. Do not repeat the signatures while the mappings are live. The preview commands below concern only the original instance. After a reset, recheck all addresses and the deployed code before preparing any transaction.

1. Verify the deployed Wasm using the [judge guide](judges.md). Check the name in the [testnet catalog](https://testnet.rgstry.xyz/). Stop if a different owner or code already occupies it.
2. Select Testnet in Varial with the public account above. Never enter a secret key in the terminal. Run `npm run registry:preview -- code` after installing dependencies.
3. Review the unsigned Stellar Lab link promptly. Check the source, fee, test network, one contract invocation and arguments. The first invocation is `publish_hash`. Sign and submit in Lab only if all values match. Save the successful transaction hash.
4. After inclusion, run `npm run registry:preview -- instance` to obtain the next sequence number. Review `register_contract` and the existing instance address. Sign and submit separately, then keep the second hash.
5. Confirm both mappings in the catalog. A preview only simulates the operation. If a transaction times out check the ledger before generating another. Generate a fresh link if it expires before signing. If the first step succeeded, repeat only the missing step.

The script resolves the open namespace from the [official CLI root](https://github.com/stellar-registry/cli/blob/main/crates/stellar-registry-build/src/registry.rs) and checks its address before building a transaction. Registry addresses and names may change after a testnet reset. See the [Stellar Registry walkthrough](https://developers.stellar.org/meetings/2026/11/12).

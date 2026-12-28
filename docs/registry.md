# Stellar Registry on testnet

The Stroopline case registry stores reports. Stellar Registry is a separate naming service. The two optional operations below associate a public name and version with code already on testnet and give the existing instance a name. They do not create a new case or deploy a second instance. The open namespace does not imply a security audit or endorsement.

| Check | Expected |
|---|---|
| Network | Stellar Testnet |
| Name | `unverified/stroopline-case-registry` |
| Version | `0.1.0` |
| Owner / author | `GBYRB4PZIAY3DTEEK5HOB4PEB5C5QHLG5JSJWR2AE75UBZPFEEK7OOIJ` |
| Code SHA-256 | `46bfd1f077694f831a81cd39a3277cb2cf5a8cc72717aafb8e432774f7d8e02b` |
| Existing instance | `CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC` |
| Open namespace contract | `CDBL7MNO7UI5OAAIC67UIWKQ4P3S6RVQSFCQXUHUW6TOFCXSYRPNHY4S` |

## Maintainer workflow

1. Verify the deployed Wasm using the [judge guide](judges.md). Check the name in the [testnet catalog](https://testnet.rgstry.xyz/). Stop if a different owner or code already occupies it.
2. Select Testnet in Varial with the public account above. Never enter a secret key in the terminal. Run `npm run registry:preview -- code` after installing dependencies.
3. Review the unsigned Stellar Lab link promptly. Check the source, fee, test network, one contract invocation and arguments. The first invocation is `publish_hash`. Sign and submit in Lab only if all values match. Save the successful transaction hash.
4. After inclusion, run `npm run registry:preview -- instance` to obtain the next sequence number. Review `register_contract` and the existing instance address. Sign and submit separately, then keep the second hash.
5. Confirm both mappings in the catalog. A preview only simulates the operation. If a transaction times out check the ledger before generating another. Generate a fresh link if it expires before signing. If the first step succeeded, repeat only the missing step.

The script resolves the open namespace from the [official CLI root](https://github.com/stellar-registry/cli/blob/main/crates/stellar-registry-build/src/registry.rs) and checks its address before building a transaction. Registry addresses and names may change after a testnet reset. See the [Stellar Registry walkthrough](https://developers.stellar.org/meetings/2026/11/12).

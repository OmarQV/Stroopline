# On Stellar testnet

| | |
|---|---|
| Case registry | [`CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC`](https://stellar.expert/explorer/testnet/contract/CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC) |
| Code upload | [`f8ae4147…`](https://stellar.expert/explorer/testnet/tx/f8ae4147981f8aa4843a52cf903471d4e2099c329ee425524fcc6f216b8bf0cf) |
| Deployment | [`68967438…`](https://stellar.expert/explorer/testnet/tx/689674384fb8ce22116ca81898a9bdca59808305f1cc57008369f5d82074fd4e) |
| SHA-256 of the code | `46bfd1f077694f831a81cd39a3277cb2cf5a8cc72717aafb8e432774f7d8e02b` |

## One whole case

Written by `npm run demo` on 26 December 2026. Run it again and you get your own.

| What happened | Transaction |
|---|---|
| 1,000 test dollars leave the victim | [`721e3732…`](https://stellar.expert/explorer/testnet/tx/721e3732cdaaca3447bc86e319616bce3009099da33049f67a91c3554621e78b) |
| The thief moves 900 to another account | [`f487f4af…`](https://stellar.expert/explorer/testnet/tx/f487f4af8c3cf09de849bcdc56fb134d2b4d49b6128017360d3385d4996aa50b) |
| The thief pays 100 to an account that asks for memos, as exchanges do | [`4d76b974…`](https://stellar.expert/explorer/testnet/tx/4d76b9747ea60276dd4c062335e8e81234f8591273c5627fb217c5d815078bb5) |
| The victim opens the case | [`50d605d5…`](https://stellar.expert/explorer/testnet/tx/50d605d56a7ba69d5cd740325a8989165599e2aeeb7106845e82e271c945927a) |
| The issuer acknowledges it | [`4d049706…`](https://stellar.expert/explorer/testnet/tx/4d049706f80ee9d78c12f166175f47a5b43ef88855630390db57949b7edf6b40) |
| The issuer freezes the account | [`12be2929…`](https://stellar.expert/explorer/testnet/tx/12be2929dc8d202db96a3991e06bfc9c21f8ca7a4985f5a0336ab6be055c994a) |
| The registry asks the asset and records 900 frozen | [`97336a07…`](https://stellar.expert/explorer/testnet/tx/97336a07723c63b949125ea8fc27a6a570c9edd66bbebc4d7ab6c5e2a33a7490) |
| The thief tries to move the money and the network refuses | [`3abd7efe…`](https://stellar.expert/explorer/testnet/tx/3abd7efe87939a779310c8c127036d2c92b4f7de93ef35ab2959ce85c7a08fd1) |
| The issuer claws back 900 and returns them to the victim | [`9453c0ff…`](https://stellar.expert/explorer/testnet/tx/9453c0ffa1695dace6cbd25a5bd1a15a0c215dfb6a94ad34ed63ecea200f74ec) |
| The victim closes the case | [`8b6ef178…`](https://stellar.expert/explorer/testnet/tx/8b6ef17884baa86a0d07ca8cf9934fab37cf16f8b52979dd907c77e4de332c79) |

The other 100 are not recovered. The case gives the payment and memo needed to claim them.

## What is real and what is not

- The contract, the freeze, the refused payment and the clawback are real transactions on testnet.
- The theft is staged. One script plays the thief, the issuer and the exchange, so the seconds between steps say nothing about how fast a real issuer answers.
- To save signatures, the victim receives the test dollars and loses them in the same transaction.

## What it costs

Opening a case cost 0.1 XLM. Closing it cost less than 0.01 XLM. The very first case cost 10.3 XLM, because it also paid to keep the contract stored for 120 days. Whoever writes after a long quiet period pays that again, in proportion.

Testnet is [reset a few times a year](https://developers.stellar.org/docs/networks). After a reset these links stop working and the contract has to be deployed again.

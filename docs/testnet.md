# On Stellar testnet

The lab and `npm run demo` open new cases on the [build verified by Stellar Expert](registry.md#stellar-expert-source-verification). The app and MCP first check this address and read the [original registry](registry.md#original-lab-instance) when the ID is absent. Existing files need no migration. The [SEP-58 reproduction](registry.md#reproduce-the-sep-58-build) remains separate.

| | |
|---|---|
| Case registry | [`CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM`](https://stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM) |
| Publish | [`ee4ef3cf…`](https://stellar.expert/explorer/testnet/tx/ee4ef3cf5e0df6cecc915063cb252a7ad387a1675e4364363d464a87d1e19aa6) |
| Deployment | [`f656ad23…`](https://stellar.expert/explorer/testnet/tx/f656ad234c300d3b96f3f543a0bebece1ff000dac7b4ab019fd3893d607a3bd4) |
| SHA-256 of the code | `e23ee5bdee2748ecadda39bef888511cb13f8456f14a0899a2097f5d6429064e` |

## Reading the outcome

The [judge walkthrough](judges.md#independent-checklist) uses a fixed [signed bundle](../web/public/lab.recovery.json). Its [receipt](https://stellar.expert/explorer/testnet/tx/4c4de75bf5f5e4e9cba853bf038c0360034cdef1b3173d456326549beeac80e0) contains a clawback and a payment. Only the payment back to the reporter counts toward recovery. A new lab run generates different identifiers.

In the 30 December 2026 browser test, the lab opened case `ffdfc13272e440dbaeae580410c56b00f208197196f90213ff4049d9e08f96ef`. After the ten steps, a fresh browser imported its bundle and checked the [new return transaction](https://stellar.expert/explorer/testnet/tx/5da1f7c014eef14166db0fe4854c65ac97c033891e3aa71495f2f71caaf3187c). It showed 900 TESTUSD returned and 100 outstanding. This run used disposable accounts.

The **Recovery bundle** in the lab and the CLI's `.recovery.json` both carry the original file, testnet case ID and payment references. Import it into **Check a case** on another device to verify the handoff. The lab uses the pinned contract address and never writes to the [naming service](registry.md).

Opening a case can extend the lifetime of contract storage. The simulated victim starts with 100 test XLM from the disposable issuer to cover reserves and fees. Wallet mode never funds the selected address. Review the simulated fee in your wallet before signing.

The transactions below are historical runs. In a fresh run, select **View report and ticket** in the same tab. The signed snapshot predates the return. The report looks up the later issuer payment independently. A successful lookup shows **900 returned, 100 outstanding**. Closing the registry entry records the end of the workflow. Testnet resets can remove earlier transactions.

## One whole case

See the [verified contract recovery](registry.md#stellar-expert-source-verification) for the current lab address. The two examples below were recorded on the original instance.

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

## Signed with a wallet

The same theft on 26 December 2026, with a person as the victim. They signed with their own wallet, from [their address](https://stellar.expert/explorer/testnet/account/GBYRB4PZIAY3DTEEK5HOB4PEB5C5QHLG5JSJWR2AE75UBZPFEEK7OOIJ), the one that deployed the contract. The program never sees that key.

| What happened | Transaction | Who signed |
|---|---|---|
| 1,000 test dollars leave the victim | [`f36f1bd6…`](https://stellar.expert/explorer/testnet/tx/f36f1bd67b8db8b698152f76a072b6d1eb425be3f7b7af57923edf7923f26ca1) | The person |
| The thief moves 900 to another account | [`78dc4b2c…`](https://stellar.expert/explorer/testnet/tx/78dc4b2c0527bf31af13d20ca0a0eb8330fed4ae1d041664cc0373587f64ec5e) | The program |
| The thief pays 100 to an account that asks for memos | [`50069cb7…`](https://stellar.expert/explorer/testnet/tx/50069cb7ea9b699926c58b70cd80f0d463377262cba546a2a623114bf5afb313) | The program |
| The victim opens the case | [`d1190c85…`](https://stellar.expert/explorer/testnet/tx/d1190c852f3879ffc2bc69429d6617df794007adb180622d91882c44181f8165) | The person |
| The issuer acknowledges it | [`99fb045c…`](https://stellar.expert/explorer/testnet/tx/99fb045c244978b0ab8f45c7b0e384c902fb878a932d105d96a0013ca906dad0) | The program |
| The issuer freezes the account | [`48fcb2f3…`](https://stellar.expert/explorer/testnet/tx/48fcb2f385ea5f7b9aa8d5545a29388d23be3e6537c51649b1d30420682ca9dc) | The program |
| The registry asks the asset and records 900 frozen | [`afcc10c0…`](https://stellar.expert/explorer/testnet/tx/afcc10c0ee9337267d8b87378c31b14d68ca6437cc7bdd01f9980d758e9de0f4) | The program |
| The thief tries to move the money and the network refuses | [`947cd728…`](https://stellar.expert/explorer/testnet/tx/947cd728c9fbb16d141d726fe1c07bfb4ab9354687794e0edf47ab5c7464ffbe) | The program |
| The issuer claws back 900 and returns them to the victim | [`22289284…`](https://stellar.expert/explorer/testnet/tx/222892849dcc83e13a85b9d755824c41bbb4de386467a6220b8eb36d68928077) | The program |
| The victim closes the case | [`4886bb1a…`](https://stellar.expert/explorer/testnet/tx/4886bb1acd413a90977d85925629a5fcbece91220018a5513466162923aeb0c9) | The person |

The case is `0ea2ffd054edc193a8717635772038fda03ec41bc73d1280101811af0151b000` in the registry. Look it up in the [web app](https://stroopline.vercel.app/app.html#check).

## What is real and what is not

- The contract, the freeze, the refused payment and the clawback are real transactions on testnet.
- The theft is staged. One script plays the thief, the issuer and the exchange, so the seconds between steps say nothing about how fast a real issuer answers.
- To save signatures, the victim receives the test dollars and loses them in the same transaction.

## What it costs

Opening a case cost 0.1 XLM. Closing it cost less than 0.01 XLM. The very first case cost 10.3 XLM, because it also paid to keep the contract stored for 120 days. Whoever writes after a long quiet period pays that again, in proportion.

Testnet is [reset a few times a year](https://developers.stellar.org/docs/networks). After a reset these links stop working and the contract has to be deployed again.

# From a report to a recovery

To practice first, open the [signed example](https://stroopline.vercel.app/app.html#example) and [compare the receipt with the report](judges.md#independent-checklist). The [network diagram](https://stroopline.vercel.app/docs.html#architecture) explains which operation requires an issuer. Changing that illustration leaves your investigation settings untouched.

## 1. Establish the scope

Paste a transaction hash or explorer URL on the [home page](https://stroopline.vercel.app/). From the map, select **Trace** or press **Ctrl+K** (**⌘K** on macOS) to open the transaction search. Check the network, origin, first receiver and asset issuer. Use separate cases for different first receivers. A saved example describes its recorded ledger. Run a new trace to assess current conditions.

## 2. Triage the payments

**Simulate a restriction** compares monitoring, the issuer's authority over one asset and a validator vote covering an account. Check the full issuer and account. Other balances are shown only when present in the trace. An estimate uses reconstructed movements when the ledger balance was unavailable. The simulation does not submit a request.

**Coverage and sources** compares held amounts, deliveries, converted outputs and fees against received amounts plus converted inputs, per asset. Percentages truncate to two decimals and inconsistent totals require review. A terminal deposit still counts in that arithmetic even when subsequent ownership is unknown. A 100% reconciliation can coexist with zero recovery.

**Share without identifiers** builds a new unsigned PDF or TXT from numeric amounts and network only. Per-asset numbers replace even asset names. No memo, label, ledger, address, link, hash, signature or timestamp from the case is included. Distinctive amounts can still reveal an incident. Check the summary before sharing. Ordinary reports, tickets and original files retain identifiers.

Open **Report**. The **Executive summary** appears first, comparing reported, returned and outstanding amounts per original asset. Below it, **Coverage and sources** separates traced ledger amounts, FIFO attribution and out-of-scope items (contract-only tokens, unsupported operations and cross-chain transfers). **Balance** breaks down conversions, deliveries, fees and the unexplained amount. Zero unexplained means the arithmetic closes for the assets read.

Use **Copy ticket** or expand **Preview ticket and export data** to export an internal support ticket as **TXT**, **Markdown** or **JSON**, or download a formula-safe **Movements CSV** for spreadsheets. Every target payment lists both the full deposit amount (to locate the deposit) and the FIFO-attributed portion, along with its transaction, operation reference and memo. JSON uses decimal strings without thousands separators. Review the recipient through a trusted channel before sharing any export. For a minimal Linear draft or a private Zendesk note, see [support integrations](tickets.md).

Select a node or press Enter when it has focus to inspect a specific account. **Who can act** opens all destinations, case download and signing. Press Escape to return to the map. Check the public label independently. Copy a request and review it before using a trusted support channel. The amount paid may include funds outside the claim. For example, if only 2 of a 5 XLM deposit were reported, the service should look for 5. In a reference like `12345:2`, the first part is the Horizon operation ID and the second identifies the movement within it. Keep the network, transaction and memo together.

## 3. Review a freeze

**Vote** is available on applicable mainnet cases. Read the creation date, whole days at the first reported transfer, earlier observed operations, reported share and remaining balance. Unknown creation or at least 30 days of age routes the account to manual review. This threshold is a project policy. An account created after the transfer shows zero days and its actual creation time.

An account freeze can affect every asset. The estimate covers traced balances only. Confirm ownership, unrelated balances, current activity and issuer permissions independently. A generated XDR is a draft. The app cannot submit a vote. On the **Report** tab, a CAP-77 contract match identifies the durability and base64 key of one ledger entry. Check what that key controls before drawing conclusions.

## 4. Preserve evidence

Download the case JSON. A wallet signature covers the original case hash. Verify the file in **Check a case** or use `npm run case:verify path/to/file.case.json`. Compare the signer, content integrity and ledger replay separately. Check the network and the time of any differences. Missing historical data can prevent replay.

Try **Change one stroop** on the home page. This signs a copy with a disposable demonstration key. Restoring the sample leaves your own files untouched.

## 5. Associate a later payment

In **Report**, paste the return transaction and select **Check payment**. Only successful direct payments after the case ledger, from outside the victim list to a reported victim in the original asset, qualify. The code and issuer must match. Duplicate operations count once. A transaction exceeding the remainder is rejected. All matching payments in a transaction are considered together. Confirm their purpose with the operator. Remove an unrelated receipt with **Remove**.

In the lab, opening the completed case in the same tab supplies the payment hash. Expect 900 returned and 100 outstanding if the ledger lookup succeeds. At the end of the lab, **Copy request for the remaining 100** prepares the service request without sending it. A closed registry entry or a freeze alone never adds a payment. The original trace can also contain funds already returned.

## Hand off a recovery

1. Select **Recovery bundle** in the lab or the report. The portable JSON contains the original case, including its signature if present, and up to 25 distinct transaction hashes. Testnet bundles can also include a registry ID.
2. In another browser open **Check a case** and select the downloaded file. Check the signature, reporter and ledger replay independently. The cover and linked references are unsigned. The cover cannot supply balances or payment times.
3. Wait for receipt checks. Lookups that fail stay visible and excluded from the totals. Use **Retry** or **Remove**. Verify intent with the operator even for a successful transfer. Export again after changes.
4. Select **Download PDF** or **HTML** for a readable snapshot. Both contain addresses and potentially sensitive memos. Share through an authorized channel. Keep the JSON for independent verification.

## Read the timeline

The first reported movement starts the UTC clock. Service arrivals come from the case. Later payments use the transaction time on Horizon. A linked testnet record must match the signed file hash, victim signer, holding and derived Stellar Asset Contract. Only an exact responder and issuer match is called issuer acknowledgement. The freeze confirmation can occur later than the freeze. A lab run measures an automated demonstration.

**Compare with today** checks Horizon and RPC for the accounts holding reported funds at the snapshot, listing case vs. current balances and authorization/CAP-77 flags alongside the UTC timestamp and ledgers. Missing responses or RPC disagreements are shown explicitly. A balance drop does not prove repayment.

**Check current CAP-77 sources** compares the current setting returned by the available RPC providers. The report records the observation time, responding hosts and ledgers. A single response does not establish agreement. Differences can reflect a change between ledgers. This optional observation never replaces signed case data.

## Watch and usability checks

In **Watch**, Stroopline checks movements, new freezes and released restrictions (restored issuer authorization or removal from CAP-77) every 20 seconds while the case stays open. Browser notifications are optional and require explicit permission. Background tabs may pause.

In **Check a case**, **Open sample case** loads a signed testnet recovery bundle (`#example`), with an offline HTML snapshot (`example.html`) if testnet is slow or reset. Inside **Report**, the collapsed **Optional usability timer** lets a consenting reviewer time a task locally and export an anonymous JSON summary (`task`, `seconds`, `hints`, `outcome`); nothing is uploaded.

## Review addresses

Compare the full addresses in the detail panel, especially when the first five and last four characters match another address in this case. This warning is a visual aid and makes no claim about ownership or intent.

Bridge names are annotations for exact contract addresses in traced movements and contract data. The sources are [Circle deployments](https://developers.circle.com/cctp/references/stellar-contracts), [Stellar USDT0 and LayerZero](https://developers.stellar.org/docs/tokens/usdt0-layerzero) and the [LayerZero testnet endpoint](https://docs.layerzero.network/v2/deployments/chains/stellar-testnet). An invocation without a visible address can be missed. Confirm the message and destination independently.

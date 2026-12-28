# From a report to a recovery

## 1. Establish the scope

Paste a transaction hash or explorer URL on the [home page](https://stroopline.vercel.app/). Check the network, origin, first receiver and asset issuer. Use separate cases for different first receivers. A saved example describes its recorded ledger. Run a new trace to assess current conditions.

## 2. Triage the payments

Open **Report**. For each original asset compare the amount reported, returns and outstanding amount. The ledger snapshot below it stays fixed. **Balance** breaks down conversions, deliveries, fees and the unexplained amount. Zero unexplained means the arithmetic closes for the assets read.

Choose a destination in **Who can act**. Check the public label independently. Copy a request and review it before using a trusted support channel. The amount paid may include funds outside the claim. For example, if only 2 of a 5 XLM deposit were reported, the service should look for 5. In a reference like `12345:2`, the first part is the Horizon operation ID and the second identifies the movement within it. Keep the network, transaction and memo together.

## 3. Review a freeze

**Vote** is available on applicable mainnet cases. Read the creation date, whole days at the first reported transfer, earlier observed operations, reported share and remaining balance. Unknown creation or at least 30 days of age routes the account to manual review. This threshold is a project policy. An account created after the transfer shows zero days and its actual creation time.

An account freeze can affect every asset. The estimate covers traced balances only. Confirm ownership, unrelated balances, current activity and issuer permissions independently. A generated XDR is a draft. The app cannot submit a vote. On the **Report** tab, a CAP-77 contract match identifies the durability and base64 key of one ledger entry. Check what that key controls before drawing conclusions.

## 4. Preserve evidence

Download the case JSON. A wallet signature covers the original case hash. Verify the file in **Check a case** or use `npm run case:verify path/to/file.case.json`. Compare the signer, content integrity and ledger replay separately. Check the network and the time of any differences. Missing historical data can prevent replay.

Try **Change one stroop** on the home page. This signs a copy with a disposable demonstration key. Restoring the sample leaves your own files untouched.

## 5. Associate a later payment

In **Report**, paste the return transaction and select **Check payment**. Only successful direct payments after the case ledger, from outside the victim list to a reported victim in the original asset, qualify. The code and issuer must match. Duplicate operations count once. A transaction exceeding the remainder is rejected. All matching payments in a transaction are considered together. Confirm their purpose with the operator. Remove an unrelated receipt with **Remove**.

In the lab, opening the completed case in the same tab supplies the payment hash. Expect 900 returned and 100 outstanding if the ledger lookup succeeds. At the end of the lab, **Copy request for the remaining 100** prepares the service request without sending it. A closed registry entry or a freeze alone never adds a payment. The original trace can also contain funds already returned.

**Download report** saves a standalone HTML document. Open it offline or print to PDF. It includes addresses, payments and potentially sensitive memos. Share only through an authorized channel. Preserve the JSON and payment references separately. Reopening a report does not restore the session. Closing the tab can discard linked receipts.

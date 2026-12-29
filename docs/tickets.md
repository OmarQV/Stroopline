# Support tickets

Start in **Map → Report → Preview ticket and export data**. Full downloads may contain account addresses, memos and transaction details. Review them locally. The two optional paths below use less information. A ticket is a request for review, never an instruction to freeze funds.

## Linear

**Draft in Linear** opens [Linear's issue composer](https://linear.app/developers/create-issues-using-linear-new) in a new tab. Only the network, the first 12 hex characters of the case digest and a standard review prompt go into the URL. These can appear in history or logs. Choose an authorized private team, review the draft, then decide whether to create the issue. A shortened reference cannot verify evidence.

## Zendesk

Download **JSON** inside the ticket section. The operator runs the following commands locally with Node.js and the repo dependencies. Replace the sample subdomain and filename. Never put secrets in the web app, repository or command line.

```powershell
$env:ZENDESK_SUBDOMAIN = 'my-team'
npm run ticket:zendesk -- ./case.ticket.json
```

The default operation is offline. Check the destination, case hash, ledger, network, deposit count and excluded payment count against the original evidence. The ticket export is unsigned. Neither the file nor customer data, payment references or memos are attached.

To send, configure **ZENDESK_EMAIL** and **ZENDESK_API_TOKEN** through your server or local secret manager for an authorized Zendesk agent. Review workspace visibility, triggers and notification rules first. Repeat the preview command with the exact confirmation value it printed.

```powershell
npm run ticket:zendesk -- ./case.ticket.json --send <preview-code>
```

Replace the entire placeholder. The code binds the preview to the destination and outgoing content. It is a confirmation, not a credential. The command makes one [ticket creation request](https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/#create-ticket) with a private initial comment and prints the agent link on success. It refuses redirects. If the response is missing, check Zendesk by case hash before retrying. The [idempotency key](https://developer.zendesk.com/api-reference/ticketing/introduction/#idempotency) can prevent duplicate retries for a limited period. There is no automatic synchronization or polling.

## Enterprise pilot

Authenticated analysts can call POST /tickets with a saved case ID for a minimal Linear draft. The operator reviews it before opening the link. Zendesk still requires the authorized local adapter. See the [enterprise guide](enterprise.md).

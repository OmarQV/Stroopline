# mcp

Stroopline for AI agents. A local [MCP](https://modelcontextprotocol.io) server: the agent starts it on your computer and calls the same engine as the web app. There is nothing to host, and no key to give it.

| Tool | What it does |
|---|---|
| `trace_theft` | Follows money from the transactions that took it, or from the accounts it was taken from. Says where it is, who can act, and which payments, operations and memos to send them |
| `propose_freeze` | Drafts the freeze by vote for money that no issuer can freeze. Checks recorded creation and age first. It sends nothing |
| `check_news` | Says what moved, was frozen, or had restrictions released (issuer authorization restored or removed from CAP-77) since the case was read |
| `save_case` | Writes that case to a new file. Never replaces one |
| `check_case` | Checks a case file from someone else: changed or not, who signed it, and whether the ledger agrees |
| `find_case` | Reads a testnet case, derives the Stellar asset address and checks whether the designated responder is the issuer |

When `verified_stellar_asset` is null, treat the freeze fields as an unverified contract response. Acknowledgement always refers to the designated responder. It is attributable to the issuer only if `responder_is_issuer` is true.

The trace includes `freeze_review` with recorded account history and matching frozen contract data keys. `check_news` is an on-demand check. Use the web app for recovery bundles, receipt tracking and PDF or HTML export. Pass the original case JSON to `check_case`.

## Connect it

Needs Node 22.18 or newer, and `npm install` in this repository. Use the full path of your copy.

Claude Code:

```bash
claude mcp add stroopline -- node /full/path/to/Stroopline/mcp/src/server.ts
```

Codex:

```bash
codex mcp add stroopline -- node /full/path/to/Stroopline/mcp/src/server.ts
```

Other clients ask for a command and its arguments:

```json
{ "mcpServers": { "stroopline": { "command": "node", "args": ["/full/path/to/Stroopline/mcp/src/server.ts"] } } }
```

Then ask, in your own words:

> This transaction took money from my account: `869b6976c19eb51e41d266aa4b5945ad1a63719c8a4dc70e19e41181be898238`. Where is the money, and what should I do?

The server runs over stdio for the lifetime of the client process. Reconnect and trace again if its in-memory case is gone. The static site does not run this server. A shared deployment would need a separate authenticated HTTP transport, isolated case storage and replacements for local filesystem tools.

## What it cannot do

- **Sign, freeze or register.** The person signs with their own wallet, and only an issuer, or a vote of the validators, can freeze.
- **Stop an agent from getting it wrong.** Amounts come exact from the engine, but the agent writes the answer. Before you send anything, open the case file and check it.
- **Trust what it reads.** Memos, names and domains are written by strangers. The server tells the agent to treat them as data, and an agent may still ignore that. Keep tools that can pay or send messages behind your approval.

| File | Job |
|---|---|
| `src/tools.ts` | The six tools |
| `src/server.ts` | Serves them over stdio |
| `test/tools.test.ts` | A real MCP client calls them, on saved data |

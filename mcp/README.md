# mcp

Stroopline for AI agents. A local [MCP](https://modelcontextprotocol.io) server: the agent starts it on your computer and calls the same engine as the web app. There is nothing to host, and no key to give it.

| Tool | What it does |
|---|---|
| `trace_theft` | Follows money taken from an account. Says where it is, who can act, and which payments and memos to send them |
| `save_case` | Writes that case to a new file. Never replaces one |
| `check_case` | Checks a case file from someone else: changed or not, who signed it, and whether the ledger agrees |
| `find_case` | Looks up a case in the testnet registry |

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

> Money was taken from `GDQE7YHNL7L7M664GJXU5VVEIBTYG44O3PHWVZCZJZQ2FDFO4S2XGAFE` and went to `GDXYRI6IONQA5YTGRLQ6O3FGJ2BWXPJTTQPUXFPSEXSRKBZLFKMZSOLP` from 2 November 2026, 06:00 UTC. Where is it, and what should I do?

## What it cannot do

- **Sign, freeze or register.** The person signs with their own wallet, and only an issuer can freeze.
- **Stop an agent from getting it wrong.** Amounts come exact from the engine, but the agent writes the answer. Before you send anything, open the case file and check it.
- **Trust what it reads.** Memos, names and domains are written by strangers. The server tells the agent to treat them as data, and an agent may still ignore that. Keep tools that can pay or send messages behind your approval.

| File | Job |
|---|---|
| `src/tools.ts` | The four tools |
| `src/server.ts` | Serves them over stdio |
| `test/tools.test.ts` | A real MCP client calls them, on saved data |

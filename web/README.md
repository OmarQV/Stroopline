# web

Five Vite pages. The public flow reads the ledger from the browser. The optional team console connects to Supabase Auth and the enterprise API.

## Evaluation routes

Start with [How to run](../README.md#how-to-run). The public routes need no keys. Choose **Evaluate Stroopline** in the hero to reach `docs.html#proofs`. The three manual checks open separate tabs and never mark themselves complete. Only the selected check IDs are kept in session storage. Reset removes them. Storage restrictions leave the checklist usable in memory.

In `docs.html#architecture`, switch between read-only Mainnet and the Testnet lab. The switch changes the illustration only. Neither the diagram nor the checklist queries external providers on load. The public status page checks providers on request. See the [expected evidence](../docs/judges.md#independent-checklist).

## Pages

| Page | What it does |
|---|---|
| `index.html` | Starts with the transaction form, followed by the Aquarius map, the YieldBlox walkthrough, and the Mainnet/Testnet and Public/private Enterprise overview. The footer groups the lab contract and its WASM separately from the reproducible SEP-58 build and the original registry. |
| `app.html` | Follows stolen money, shows, signs and watches a case (including released freezes), exports tickets/CSV/PDF/HTML, compares with today, drafts a freeze by vote, checks files or `#example`, and looks up the registry |
| `docs.html` | Searchable English and Spanish guides, evidence center, local team and API exercises, service checks, OpenAPI, MCP, Telegram, tickets and signed webhook delivery |
| `enterprise.html` | Private [team console](../docs/enterprise.md) with session-only access, evidence, payments, keys, monitoring, usage and audit |
| `lab.html` | Runs the staged theft of [`demo`](../demo) live on the [verified testnet contract](../docs/registry.md#stellar-expert-source-verification), with a recovery summary and ledger milestone timings |

Public examples and transaction searches can be linked in `app.html` using `#yieldblox`, `#mercado-bitcoin`, `#aquarius`, `#example` (signed testnet sample), or `#mainnet=` and the transactions of any other theft. `public/example.html` provides an offline summary without network calls. Local files and the lab route `#mine` rely on local data. Share the original case separately. Read the [operator guide](../docs/incident.md).

| File | Job |
|---|---|
| `src/proofs.ts` | Manual checklist and evidence links at `#proofs` and optional public service checks at `#status` |
| `src/architecture.ts`, `src/evaluation.css` | Bilingual network diagram, scope, setup and review layout |
| `browser/evaluation.spec.ts` | Entry point, keyboard checks, tab persistence, reset, receipt reference, offline diagram and responsive layout |
| `src/practice-room.ts`, `src/sandbox.ts` | Local-only exercises at `#workspace`, `#playground` and `#delivery`. The team and API examples pin the signed sample hash. Update the pin and scenario amounts together when replacing the sample. |
| `src/review.ts`, `src/scenario.ts` | Per-asset reconciliation, comparison of restriction scopes and identifier-free summaries |
| `src/workspace.css` | Floating navigation, transaction search, account inspector and testnet layout |
| `src/shell.ts` | What the pages share: the search, the language, light or dark, and the wallet |
| `src/landing.ts` | Puts a real theft on the first page: its map, who can act, and what happens to its hash if one number changes |
| `src/evidence.ts` | Signs a disposable sample, changes one stroop and verifies both copies |
| `src/incident.ts` | Executive summary, coverage and sources, interactive timeline, HTML/PDF/bundle/ticket/CSV exports, receipt checks and account impact |
| `src/ticket.ts` | Internal support ticket (TXT, Markdown, JSON), minimal Linear draft and formula-safe Movements CSV |
| `src/current.ts` | Live comparison against Horizon and RPC CAP-77 sources, kept separate from the signed case |
| `src/metrics.ts` | Elapsed ledger milestone intervals for the lab summary and incident timeline |
| `src/practice.ts` | Voluntary, local usability timer with anonymous JSON export |
| `src/pdf.ts` | Client-side multilingual PDF report generation via lazy-loaded `pdfmake` with local upright Roboto regular and medium faces |
| `src/scenery.ts` | The moving backgrounds: a sea of dots with a stolen line running through it, a cloth, and the name in dots. Our own WebGL, without a library |
| `src/story.ts` | Moves the dots of the first page while someone reads |
| `src/lab.ts` | Runs the theft and moves the dots as each step reaches the ledger |
| `src/dots.ts` | A thousand dots that travel between accounts on a canvas |
| `src/app.ts` | Opens cases: by address, from the forms or from a file |
| `src/case-view.ts` | One case: the map, who can act, every step and whether it adds up |
| `src/graph.ts` | Which accounts and payments go in the map, and where, so that nothing is cut or covered |
| `src/graph-view.ts` | Draws the map, replays the money, and lets people zoom, choose an account or drag it. The zoom is [d3-zoom](https://d3js.org/d3-zoom) |
| `src/badge.ts` | Role icons, service marks matched by mainnet address and label, and asset logos matched by issuer |
| `src/icons` | Original 32-unit line icons for navigation, accounts and report actions |
| `src/logos` | The logos of XLM, USDC and EURC, and where they come from |
| `src/style.css`, `src/home.css` | The look of every page, and of the first one |
| `src/watch-view.ts` | Looks at the accounts of a case while the page is open |
| `src/words.ts` | What a case says, in plain sentences, and the request to send to an issuer or a service |
| `src/lang.ts` | English and Spanish |
| `src/connect.ts` | Connects the Varial (Freighter) browser extension |
| `src/wallet.ts` | Signs with it |
| `src/dom.ts` | Creates elements. Text never goes in as HTML, because case files come from strangers |

Each text has its Spanish next to it: `data-es` in the HTML, `say(en, es)` in the code. A test fails if one is missing.

The colour of an account or a dot says what can be done about that money, and it is never the only sign: every kind of account has its own icon, and frozen dots are square and stay still. The pages start in dark mode. On desktop the workspace dock groups language, theme and wallet controls. On small screens the navigation moves to the bottom and the tools stay at the top. Nothing moves for people who ask their system for less motion, and there are buttons to stop the map and the backgrounds.

The letters are [Geist](https://vercel.com/font), under the Open Font License, and the sun and the moon are from [Lucide](https://lucide.dev).

`npm run web` opens it on your computer. `npm run web:build` writes it to `dist`, and every push to `main` publishes it.

Wallets may refuse to sign on pages without https, so use the published page to sign.

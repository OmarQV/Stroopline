# web

Three static pages. There is no server: they ask public Stellar servers for ledger data and do the rest in the browser.

| Page | What it does |
|---|---|
| `index.html` | Says what this is, with a real theft on the first screen |
| `app.html` | Follows stolen money, shows, signs and watches a case, drafts a freeze by vote, checks a file from someone else, and looks up the registry |
| `lab.html` | Runs the staged theft of [`demo`](../demo) live |

Every case has its own address in `app.html`, so it can be shared: `#yieldblox`, `#mercado-bitcoin`, `#aquarius`, or `#mainnet=` and the transactions of any other theft.

| File | Job |
|---|---|
| `src/shell.ts` | What the pages share: the search, the language, light or dark, and the wallet |
| `src/landing.ts` | Draws the theft of the first page |
| `src/story.ts` | Moves the dots of the first page while someone reads |
| `src/lab.ts` | Runs the theft and moves the dots as each step reaches the ledger |
| `src/dots.ts` | A thousand dots that travel between accounts on a canvas |
| `src/app.ts` | Opens cases: by address, from the forms or from a file |
| `src/case-view.ts` | One case: the map, who can act, every step and whether it adds up |
| `src/graph.ts` | Which accounts and payments go in the map, and where, so that nothing is cut or covered |
| `src/graph-view.ts` | Draws the map, replays the money, and lets people zoom, choose an account or drag it. The zoom is [d3-zoom](https://d3js.org/d3-zoom) |
| `src/badge.ts` | The shape and the icon of each kind of account. The icons are from [Lucide](https://lucide.dev) |
| `src/watch-view.ts` | Looks at the accounts of a case while the page is open |
| `src/words.ts` | What a case says, in plain sentences, and the request to send to an issuer or a service |
| `src/lang.ts` | English and Spanish |
| `src/connect.ts` | Connects the Varial (Freighter) browser extension |
| `src/wallet.ts` | Signs with it |
| `src/dom.ts` | Creates elements. Text never goes in as HTML, because case files come from strangers |

Each text has its Spanish next to it: `data-es` in the HTML, `say(en, es)` in the code. A test fails if one is missing.

The colour of an account or a dot says what can be done about that money, and it is never the only sign: every kind of account has its own shape and icon, and frozen dots are square and stay still. The pages open in light, and the button at the top changes them to dark. Nothing moves for people who ask their system for less motion, and there is a pause button.

`npm run web` opens it on your computer. `npm run web:build` writes it to `dist`, and every push to `main` publishes it.

Wallets may refuse to sign on pages without https, so use the published page to sign.

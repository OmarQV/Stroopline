# web

Two static pages. There is no server: they ask public Stellar servers for ledger data and do the rest in the browser.

| Page | What it does |
|---|---|
| `index.html` | Says what Stroopline is, and runs the staged theft of [`demo`](../demo) live |
| `app.html` | Follows stolen money, shows, signs and watches a case, drafts a freeze by vote, checks a file from someone else, and looks up the registry |

| File | Job |
|---|---|
| `src/shell.ts` | The top of both pages: language and wallet |
| `src/landing.ts` | Runs the theft and moves the dots as each step reaches the ledger |
| `src/story.ts` | The YieldBlox theft, told while the person scrolls |
| `src/dots.ts` | A thousand dots that travel between accounts on a canvas |
| `src/app.ts` | The forms of the app page |
| `src/case-view.ts` | One case: where the money is, who can act and whether it adds up |
| `src/watch-view.ts` | Looks at the accounts of a case while the page is open |
| `src/words.ts` | What a case says, in plain sentences, and the request to send to an issuer or a service |
| `src/lang.ts` | English and Spanish |
| `src/connect.ts` | Connects the Varial (Freighter) browser extension |
| `src/wallet.ts` | Signs with it |
| `src/dom.ts` | Creates elements. Text never goes in as HTML, because case files come from strangers |

Each text has its Spanish next to it: `data-es` in the HTML, `say(en, es)` in the code. A test fails if one is missing.

The colour of a dot says what can be done about that money. Frozen money is square and stays still, so the colour is never the only sign. Nothing moves for people who ask their system for less motion, and there is a pause button.

`npm run web` opens it on your computer. `npm run web:build` writes it to `dist`, and every push to `main` publishes it.

Wallets may refuse to sign on pages without https, so use the published page to sign.

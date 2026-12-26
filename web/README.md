# web

Two static pages. There is no server: they ask public Stellar servers for ledger data and do the rest in the browser.

| Page | What it does |
|---|---|
| `index.html` | Says what Stroopline is, and runs the staged theft of [`demo`](../demo) live |
| `app.html` | Follows stolen money, shows and signs a case, checks a file from someone else, and looks up the registry |

| File | Job |
|---|---|
| `src/landing.ts` | Runs the theft and draws each step as it reaches the ledger |
| `src/app.ts` | The forms of the app page |
| `src/case-view.ts` | One case: where the money is, who can act and whether it adds up |
| `src/words.ts` | What a case says, in plain sentences, and the request to send to an issuer or a service |
| `src/wallet.ts` | Signs with the Varial (Freighter) browser extension |
| `src/dom.ts` | Creates elements. Text never goes in as HTML, because case files come from strangers |

`npm run web` opens it on your computer. `npm run web:build` writes it to `dist`, and every push to `main` publishes it.

Wallets may refuse to sign on pages without https, so use the published page to sign.

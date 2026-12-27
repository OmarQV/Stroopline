/**
 * Runs the theft of demo/theft.ts in the terminal.
 * With an address, the victim is that account and signs with its own wallet.
 */
import { writeFileSync } from 'node:fs'
import { REGISTRY } from '../demo/registry.ts'
import { horizon } from '../demo/testnet.ts'
import { DEPOSITED, DOLLAR, ORDER, runTheft, STEPS, type TheftEvent } from '../demo/theft.ts'
import { writeCaseFile } from '../engine/src/index.ts'
import { amount, printCase, short } from '../engine/src/report.ts'
import { withWallet } from './wallet.ts'

let steps = 0, exchange = '', path = ''

function show(event: TheftEvent): void {
  switch (event.kind) {
    case 'step': return console.log(`\n${++steps}. ${STEPS[event.step]}`)
    case 'transaction': return console.log(`   ${event.what.padEnd(12)} https://stellar.expert/explorer/testnet/tx/${event.hash}`)
    case 'note': return console.log(`   ${event.text}`)
    case 'accounts':
      exchange = event.accounts.exchange
      return console.table(event.accounts)
    case 'traced': return printCase(event.case)
    case 'signed':
      path = `demo-${event.file.hash.slice(0, 8)}.case.json`
      writeFileSync(path, writeCaseFile(event.file), { flag: 'wx' })
      return console.log(`   Saved ${path}`)
    case 'opened': return console.log(`   Registry ${REGISTRY}\n   Case     ${event.caseId}`)
    case 'closed':
      console.table({
        acknowledged: `${event.acknowledged} s after opening`,
        'freeze confirmed': `${event.frozen} s after opening`,
        closed: `${event.closed} s after opening`,
        'from theft to freeze': `${event.frozenAfterTheft} s`,
        returned: `${amount(event.returned)} ${DOLLAR}`,
        'still to claim': `${DEPOSITED} ${DOLLAR} from ${short(exchange)}, "${ORDER}"`,
      })
      return console.log(`Check the case yourself: npm run case:verify ${path}`)
  }
}

const wallet = process.argv[2]
if (wallet && !(await horizon.loadAccount(wallet).then(() => true, () => false))) {
  console.error(`Could not find the account ${wallet} on testnet`)
  process.exit(1)
}
for await (const event of runTheft(wallet ? withWallet(wallet) : undefined)) show(event)

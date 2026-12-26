import './style.css'
import cases from '../../fixtures/cases.json'
import mercadoBitcoin from '../../fixtures/mercado-bitcoin.json?url'
import yieldblox from '../../fixtures/yieldblox.json?url'
import {
  buildCase, checkFile, FixtureSource, hashCase, HorizonSource, readCaseFile, recheck, type Case, type Network,
} from '../../engine/src/index.ts'
import { caseView } from './case-view.ts'
import { el, find, messageOf } from './dom.ts'

const output = find('#output')
const SAVED = { yieldblox, 'mercado-bitcoin': mercadoBitcoin }

/** Shows the last thing asked for, even if an earlier one answers later. */
let asked = 0
async function show(waiting: string, work: () => Promise<(Node | string)[]>): Promise<void> {
  const turn = ++asked
  output.replaceChildren(el('p', { role: 'status' }, waiting))
  output.scrollIntoView({ block: 'start' })
  const nodes = await work().catch((error) => [el('p', { className: 'problem', role: 'alert' }, messageOf(error))])
  if (turn !== asked) return
  output.replaceChildren(...nodes)
  output.scrollIntoView({ block: 'start' })
}

const withoutSignature = async (subject: Case) => caseView({ case: subject, hash: await hashCase(subject), signature: null })
const check = (state: 'yes' | 'no' | 'open', text: string) => el('li', { className: state }, text)

async function openFile(contents: string): Promise<(Node | string)[]> {
  const file = readCaseFile(contents)
  const { hashMatches, signature, signedByVictim } = await checkFile(file)
  const checks = el('ul', { className: 'checks' },
    check(hashMatches ? 'yes' : 'no', hashMatches ? 'Nobody changed it after its hash was written' : 'It was changed after its hash was written'),
    signature === 'missing' ? check('no', 'Nobody signed it')
      : signature === 'invalid' ? check('no', 'Its signature is not valid for these contents')
        : signedByVictim ? check('yes', 'Signed with the key of the account that lost the money')
          : check('no', `Signed with the key of another account: ${file.signature!.account}`),
  )
  const ledger = check('open', `Repeating it on ${file.case.network}, from public data`)
  checks.append(ledger)
  HorizonSource.open(file.case.network, file.case.asOfLedger).then((source) => recheck(source, file.case)).then(({ differences, changes }) => {
    ledger.replaceWith(
      differences.length === 0 ? check('yes', 'The ledger gives the same case')
        : check('no', `The ledger does not give this case. First difference, in ${differences[0]!.where}: the case says ${differences[0]!.inCase}, the ledger ${differences[0]!.onLedger}`),
      ...changes.map(({ account, what, inCase, today }) => check('open', `Changed since: ${what} of ${account.slice(0, 8)}…, from “${inCase}” to “${today}”`)),
    )
  }, (error) => ledger.replaceWith(check('open', `Could not repeat it: ${messageOf(error)}`)))
  return [el('h2', {}, 'Can you trust this file?'), checks, await caseView(file)]
}

const field = (form: FormData, name: string) => String(form.get(name)).trim()

find<HTMLFormElement>('#follow').onsubmit = (event) => {
  event.preventDefault()
  const form = new FormData(event.currentTarget as HTMLFormElement)
  void show('Following the money. This can take a minute if many accounts are involved.', async () => {
    const since = new Date(`${field(form, 'since')}Z`).toISOString()
    const source = await HorizonSource.open(field(form, 'network') as Network)
    return [await withoutSignature(await buildCase(source, { victim: field(form, 'victim'), receiver: field(form, 'receiver'), since }))]
  })
}

find<HTMLInputElement>('#check input').onchange = (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) void show('Reading the file', async () => openFile(await file.text()))
}

/** #yieldblox and #mercado-bitcoin open a saved case. */
function fromAddress(): void {
  const name = location.hash.slice(1)
  if (name === 'yieldblox' || name === 'mercado-bitcoin') {
    void show('Following the money', async () => {
      const { title, source, input } = cases[name]
      const fixture = await (await fetch(SAVED[name])).json()
      return [
        el('h2', {}, title),
        el('p', {}, 'From public data saved on 25 December 2026. ', el('a', { href: source, target: '_blank', rel: 'noreferrer' }, 'What was reported about it')),
        await withoutSignature(await buildCase(new FixtureSource(fixture), input)),
      ]
    })
  }
}
window.onhashchange = fromAddress
fromAddress()

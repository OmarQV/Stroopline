import './landing.css'
import cases from '../../fixtures/cases.json'
import mercadoBitcoin from '../../fixtures/mercado-bitcoin.json?url'
import yieldblox from '../../fixtures/yieldblox.json?url'
import { openRegistry } from '../../demo/registry.ts'
import {
  buildCase, checkFile, FixtureSource, fromHex, hashCase, HorizonSource, readCaseFile, recheck, toHex, type Case, type Network,
} from '../../engine/src/index.ts'
import { caseView } from './case-view.ts'
import { el, find, messageOf } from './dom.ts'
import { when } from './words.ts'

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

async function registered(id: string): Promise<Node[]> {
  const registry = await openRegistry()
  const found = (await registry.get({ case_id: fromHex(id) }, {})).result
  if (found.isErr()) throw new Error('There is no case with that number in the testnet registry')
  const { status, case_hash, opened_at, acknowledged_at, freeze_confirmed_at, closed_at } = found.unwrap()
  const at = (text: string, time?: bigint) => time !== undefined && check('yes', `${text} on ${when(new Date(Number(time) * 1000).toISOString())} UTC`)
  return [
    el('h2', {}, `In the registry: ${status.tag.toLowerCase()}`),
    el('ul', { className: 'checks' }, at('Opened', opened_at), at('Acknowledged by the issuer', acknowledged_at),
      at('Freeze confirmed by the asset itself', freeze_confirmed_at), at('Closed', closed_at)),
    el('p', { className: 'small hash' }, `SHA-256 of the case: ${toHex(case_hash)}`),
  ]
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

find<HTMLFormElement>('#lookup').onsubmit = (event) => {
  event.preventDefault()
  const id = field(new FormData(event.currentTarget as HTMLFormElement), 'id')
  void show('Asking the registry', () => registered(id))
}

/** #yieldblox and #mercado-bitcoin open a saved case. #mine opens the one the live theft has just written. */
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
  } else if (name === 'mine') {
    const saved = sessionStorage.getItem('case')
    if (!saved) return output.replaceChildren(el('p', {}, 'Run the live theft on the first page to get a case here.'))
    const { contents, caseId } = JSON.parse(saved) as { contents: string; caseId: string }
    void show('Reading the case', async () => [...await registered(caseId), ...await openFile(contents)])
  }
}
window.onhashchange = fromAddress
fromAddress()

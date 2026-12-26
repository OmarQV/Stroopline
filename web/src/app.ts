import './style.css'
import cases from '../../fixtures/cases.json'
import mercadoBitcoin from '../../fixtures/mercado-bitcoin.json?url'
import yieldblox from '../../fixtures/yieldblox.json?url'
import { buildCase, FixtureSource, hashCase, HorizonSource, type Case, type Network } from '../../engine/src/index.ts'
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

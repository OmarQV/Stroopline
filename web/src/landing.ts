import aquarius from '../../fixtures/aquarius.json?url'
import cases from '../../fixtures/cases.json'
import { buildCase, FixtureSource, hashCase, whoCanAct } from '../../engine/src/index.ts'
import { badgeOf } from './badge.ts'
import { el, find, messageOf, phrase } from './dom.ts'
import { graphView } from './graph-view.ts'
import { say, spoken } from './lang.ts'
import { cloth, isStill, nameInDots, sea, setStill } from './scenery.ts'
import { onSearch } from './shell.ts'
import { code, nameOf, STATE_OF, tidy, who } from './words.ts'
import './story.ts'

onSearch((address) => location.assign(`./app.html#${address}`))

const canvas = (id: string) => find<HTMLCanvasElement>(id)
sea(canvas('#sea'))
cloth(canvas('#cloth'))
cloth(canvas('#cloth-end'))
void document.fonts.load("700 100px 'Geist Variable'", 'A').then(() => nameInDots(canvas('#name'), 'Stroopline'))

const pause = find('#still')
const write = () => pause.replaceChildren(isStill() ? phrase('Move the backgrounds', 'Mover los fondos') : phrase('Stop the backgrounds', 'Detener los fondos'))
pause.onclick = () => {
  setStill(!isStill())
  write()
}
write()

const map = find('#map')
try {
  const subject = await buildCase(new FixtureSource(await (await fetch(aquarius)).json()), cases.aquarius.input)
  // The same case with the next ledger instead of its own.
  const [hash, changed] = await Promise.all([subject, { ...subject, asOfLedger: subject.asOfLedger + 1 }].map(hashCase))
  const line = (state: 'yes' | 'no', text: string, value: string) => el('li', { className: state }, text, el('span', { className: 'hash' }, value))
  const draw = () => {
    map.replaceChildren(graphView(subject, () => {}).element)
    find('#actors').replaceChildren(...whoCanAct(subject).map(({ step, stroops, asset, name, account }) =>
      el('li', {}, badgeOf(STATE_OF[step]), el('span', {}, el('b', {}, name ?? who(account)), nameOf(STATE_OF[step])), el('span', { className: 'much' }, `${tidy(stroops).split('.')[0]} ${code(asset)}`))))
    find('#proof').replaceChildren(el('ul', { className: 'checks' },
      line('yes', say('The case of this theft', 'El caso de este robo'), hash!), line('no', say('The same one with a single number changed', 'El mismo, con un solo número cambiado'), changed!)))
  }
  draw()
  addEventListener('language', draw)
} catch (error) {
  map.replaceChildren(el('p', { className: 'problem' }, messageOf(error)))
}

/** The last ledger, while someone is looking. Without a connection the line is not there. */
async function readLedger(): Promise<void> {
  if (document.hidden) return
  const answer = await fetch('https://horizon.stellar.org/').then((response) => response.json(), () => null) as { history_latest_ledger?: number } | null
  find('#live').hidden = !answer?.history_latest_ledger
  if (answer?.history_latest_ledger) find('#ledger').textContent = new Intl.NumberFormat(spoken()).format(answer.history_latest_ledger)
}
void readLedger()
setInterval(readLedger, 6000)

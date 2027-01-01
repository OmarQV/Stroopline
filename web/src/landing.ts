import aquarius from '../../fixtures/aquarius.json?url'
import cases from '../../fixtures/cases.json'
import { buildCase, FixtureSource, whoCanAct } from '../../engine/src/index.ts'
import { actionBadge } from './badge.ts'
import { el, find, messageOf, phrase } from './dom.ts'
import { graphView } from './graph-view.ts'
import { say, spoken } from './lang.ts'
import { cloth, isStill, nameInDots, sea, setStill } from './scenery.ts'
import { onSearch } from './shell.ts'
import { code, nameOf, STATE_OF, tidy, who } from './words.ts'
import { evidence } from './evidence.ts'
import './story.ts'
import { mountChannels } from './channels.ts'

mountChannels()

// Keep the direct link usable without JS. Only contact YouTube on a deliberate play.
const watch = find<HTMLAnchorElement>('#watch-demo')
const player = find<HTMLDialogElement>('#demo-player')
find<HTMLAnchorElement>('#demo-player a').href = watch.href
watch.onclick = event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !player.showModal) return
  event.preventDefault()
  player.showModal()
  player.append(el('iframe', {
    title: say('Stroopline demo in English', 'Demo de Stroopline en inglés'),
    src: 'https://www.youtube-nocookie.com/embed' + watch.pathname + '?autoplay=1&rel=0',
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
    allowFullscreen: true,
    referrerPolicy: 'strict-origin-when-cross-origin',
  }))
}
find('#demo-player button').onclick = () => player.close()
player.onclick = event => { if (event.target === player) player.close() }
player.onclose = () => player.querySelector('iframe')?.remove()

onSearch((address) => location.assign(`./app.html#${address}`))

const canvas = (id: string) => find<HTMLCanvasElement>(id)
sea(canvas('#sea'))
cloth(canvas('#cloth'))
cloth(canvas('#cloth-end'))
void document.fonts.load("700 100px 'Geist Variable'", 'A').then(() => nameInDots(canvas('#name'), 'Stroopline'))

const pause = find('#still')
const write = () => {
  document.body.classList.toggle('quiet-motion', isStill())
  dispatchEvent(new Event('channel-motion'))
  pause.replaceChildren(isStill() ? phrase('Move the backgrounds', 'Mover los fondos') : phrase('Stop the backgrounds', 'Detener los fondos'))
}
pause.onclick = () => {
  setStill(!isStill())
  write()
}
write()

const map = find('#map')
try {
  const subject = await buildCase(new FixtureSource(await (await fetch(aquarius)).json()), cases.aquarius.input)
  const draw = () => {
    map.replaceChildren(graphView(subject, () => {}).element)
    find('#actors').replaceChildren(...whoCanAct(subject).map(({ step, stroops, asset, name, account }) =>
      el('li', {}, actionBadge(subject, STATE_OF[step], account, name), el('span', {}, el('b', {}, name ?? who(account)), nameOf(STATE_OF[step])), el('span', { className: 'much' }, `${tidy(stroops).split('.')[0]} ${code(asset)}`))))
  }
  draw()
  find('#proof').replaceChildren(await evidence(subject))
  addEventListener('language', draw)
} catch (error) {
  map.replaceChildren(el('p', { className: 'problem' }, messageOf(error)))
}

// Both controls select the search network. The lab always uses disposable testnet funds.
const network = find<HTMLSelectElement>('#start [name=network]')
const choices = document.querySelectorAll<HTMLButtonElement>('[data-net]')
let version = 0
async function readLedger(): Promise<void> {
  if (document.hidden) return
  const turn = ++version
  const test = network.value === 'testnet'
  const label = test ? 'Testnet' : 'Mainnet'
  const status = find('#live')
  try {
    const response = await fetch(test ? 'https://horizon-testnet.stellar.org/' : 'https://horizon.stellar.org/', { signal: AbortSignal.timeout(5500) })
    const ledger = response.ok && (await response.json()).history_latest_ledger
    if (!Number.isSafeInteger(ledger)) throw new Error()
    if (version !== turn) return
    status.classList.remove('offline')
    status.textContent = label + ' · ledger ' + new Intl.NumberFormat(spoken()).format(ledger) + ' · ' + new Date().toISOString().slice(11, 19) + ' UTC'
  } catch {
    if (version !== turn) return
    status.classList.add('offline')
    status.textContent = label + say(' · Horizon unavailable. Retrying…', ' · Horizon sin respuesta. Reintentando…')
  }
}
function choose() {
  const test = network.value === 'testnet'
  find('.network-showcase').classList.toggle('sandbox', test)
  for (const button of choices) button.ariaPressed = String(button.dataset.net === network.value)
  find('#testnet-guide').hidden = !test
  find('#mainnet-guide').hidden = test
  find('#net-hint').replaceChildren(test ? phrase('Testnet · test assets only', 'Testnet · solo activos de prueba') :
    phrase('Mainnet · read-only tracing', 'Mainnet · rastreo de solo lectura'))
  find('#live').textContent = ''
  void readLedger()
}
for (const button of choices) button.onclick = () => { network.value = button.dataset.net!; choose() }
network.onchange = choose
addEventListener('language', choose)
document.addEventListener('visibilitychange', () => { if (!document.hidden) choose() })
choose()
setInterval(readLedger, 15000)

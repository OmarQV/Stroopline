/** Keeps looking at the accounts of a case while the page is open, and says when the money moves. */
import { watchCase, type Case } from '../../engine/src/index.ts'
import { el, messageOf } from './dom.ts'
import { say } from './lang.ts'
import { newsLine } from './words.ts'

const EVERY = 20_000

export function watchView(subject: Case): HTMLElement[] {
  const accounts = new Set(subject.holdings.filter(({ held }) => held > 0n).map(({ account }) => account)).size
  if (accounts === 0) return []
  const look = watchCase(subject), title = document.title
  let timer: number | undefined, watching = false

  const status = el('p', { role: 'status' }), news = el('ul', { className: 'checks', ariaLive: 'assertive' })
  const again = el('button', { type: 'button', hidden: true, onclick: () => dispatchEvent(new CustomEvent('follow', { detail: subject })) }, say('Follow the money again', 'Seguir el dinero otra vez'))
  const button = el('button', { type: 'button', className: 'quiet', onclick: () => (watching ? stop() : start()) })
  const label = () => button.replaceChildren(watching ? say('Stop watching', 'Dejar de vigilar') : say('Watch these accounts', 'Vigilar estas cuentas'))

  function stop(): void {
    watching = false
    clearTimeout(timer)
    document.title = title
    label()
  }
  function start(): void {
    watching = true
    label()
    status.textContent = say('Looking', 'Mirando')
    void turn()
  }
  async function turn(): Promise<void> {
    try {
      const found = await look()
      const time = new Date().toTimeString().slice(0, 8)
      status.textContent = found.length || news.childElementCount ? say(`Last look at ${time}.`, `Última revisión a las ${time}.`)
        : say(`Last look at ${time}. Nothing has moved since the case was read.`, `Última revisión a las ${time}. Nada se ha movido desde que se leyó el caso.`)
      news.append(...found.map((item) => el('li', { className: item.kind === 'moved' ? 'no' : 'yes' }, newsLine(item))))
      if (found.some(({ kind }) => kind === 'moved')) {
        again.hidden = false
        document.title = `(!) ${say('The money moved', 'El dinero se movió')}`
      }
    } catch (error) {
      status.textContent = `${say('Could not look this time. Trying again.', 'No se pudo mirar esta vez. Se intentará otra vez.')} ${messageOf(error)}`
    }
    // The page may show another case by now.
    if (watching && button.isConnected) timer = window.setTimeout(turn, EVERY)
    else if (watching) stop()
  }

  label()
  return [
    el('h2', {}, say('Watch it', 'Vigilarlo')),
    el('p', {}, accounts === 1
      ? say('One account still holds reported money. While this page is open, it can tell you as soon as something leaves it.', 'Una cuenta todavía tiene dinero reportado. Mientras esta página esté abierta, puede avisarte en cuanto salga algo.')
      : say(`${accounts} accounts still hold reported money. While this page is open, it can tell you as soon as something leaves them.`, `${accounts} cuentas todavía tienen dinero reportado. Mientras esta página esté abierta, puede avisarte en cuanto salga algo.`)),
    el('div', { className: 'actions' }, button, again), status, news,
  ]
}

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
  let timer: number | undefined, watching = false, busy = false
  const opt = el('button', { type: 'button', className: 'quiet', ariaPressed: 'false' })
  const permission = el('p', { className: 'small', role: 'status' })
  const canNotify = window.isSecureContext && 'Notification' in window
  const alerts = (enabled: boolean) => {
    opt.ariaPressed = String(enabled)
    opt.textContent = enabled ? say('Mute notifications', 'Silenciar avisos') : say('Enable notifications', 'Activar avisos')
  }
  alerts(false)
  opt.onclick = async () => {
    if (opt.ariaPressed === 'true') return alerts(false)
    opt.disabled = true
    try {
      const ok = await Notification.requestPermission() === 'granted'
      alerts(ok && watching)
      permission.textContent = ok ? '' : say('Permission unavailable. Updates stay here.', 'Sin permiso. Verás las novedades aquí.')
    } catch { permission.textContent = say('Use in-page alerts on this device.', 'Usa los avisos de esta página en este dispositivo.') }
    finally { opt.disabled = false }
  }

  const status = el('p', { role: 'status' }), news = el('ul', { className: 'checks', ariaLive: 'assertive' })
  const again = el('button', { type: 'button', hidden: true, onclick: () => dispatchEvent(new CustomEvent('follow', { detail: subject })) }, say('Follow the money again', 'Seguir el dinero otra vez'))
  const button = el('button', { type: 'button', className: 'quiet', onclick: () => (watching ? stop() : start()) })
  const label = () => { opt.hidden = !watching || !canNotify; button.replaceChildren(watching ? say('Stop watching', 'Dejar de vigilar') : say('Watch these accounts', 'Vigilar estas cuentas')) }

  function stop(): void {
    watching = false
    alerts(false)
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
    if (!button.isConnected) return stop()
    if (busy) return
    busy = true
    try {
      const found = await look()
      if (!button.isConnected) return
      if (watching && found.length && opt.ariaPressed === 'true') {
        try {
          new Notification('Stroopline · ' + subject.network, {
            body: say('New activity. Review the Watch tab.', 'Hay novedades. Revisa la sección Vigilar.'),
          })
        } catch { alerts(false); permission.textContent = say('Alerts available here only.', 'Avisos disponibles solo aquí.') }
      }
      const time = new Date().toISOString().slice(11, 19) + ' UTC'
      status.textContent = found.length || news.childElementCount ? say(`Last look at ${time}.`, `Última revisión a las ${time}.`)
        : say(`Last look at ${time}. Nothing has moved since the case was read.`, `Última revisión a las ${time}. Nada se ha movido desde que se leyó el caso.`)
      news.append(...found.map((item) => el('li', { className: item.kind === 'frozen' ? 'yes' : 'no' }, newsLine(item))))
      if (watching && found.some(({ kind }) => kind !== 'frozen')) {
        again.hidden = false
        document.title = `(!) ${say('Check activity', 'Revisa la actividad')}`
      }
    } catch (error) {
      status.textContent = `${say('Could not look this time. Trying again.', 'No se pudo mirar esta vez. Se intentará otra vez.')} ${messageOf(error)}`
    } finally { busy = false }
    // The page may show another case by now.
    if (watching && button.isConnected) timer = window.setTimeout(turn, EVERY)
    else if (watching) stop()
  }

  label()
  return [
    el('p', {}, accounts === 1
      ? say('One account held reported funds at the snapshot.', 'Una cuenta tenía fondos reportados al corte.')
      : say(`${accounts} accounts held reported funds at the snapshot.`, `${accounts} cuentas tenían fondos reportados al corte.`)),
    el('p', { className: 'small' }, say('Checks movements and restrictions every 20 seconds while this case stays open. Background tabs may pause.',
      'Revisa movimientos y restricciones cada 20 segundos con el caso abierto. El navegador puede pausar la pestaña.')),
    el('div', { className: 'actions' }, button, opt, again), permission, status, news,
  ]
}

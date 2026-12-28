import './shell.ts'
// Import the helpers directly. A lazy import of the engine barrel can pull in the map page's form handlers.
import { readCaseFile, writeCaseFile, writeRecovery } from '../../engine/src/file.ts'
import { whoCanAct } from '../../engine/src/actions.ts'
import { request } from './words.ts'
import type { TheftEvent } from '../../demo/theft.ts'
import { Unconfirmed, type Signer } from '../../demo/testnet.ts'
import { action, download, el, external, find, messageOf, phrase } from './dom.ts'
import { say } from './lang.ts'
import { Dots, type Layout } from './dots.ts'
import type { Prompt } from './wallet.ts'

type Transaction = Extract<TheftEvent, { kind: 'transaction' }>['what']
const TRANSACTIONS: Record<Transaction, [en: string, es: string]> = {
  prepared: ['Accounts', 'Cuentas'], issued: ['Test dollar', 'Dólar de prueba'], stolen: ['Theft', 'Robo'], moved: ['900 moved', '900 movidos'],
  deposited: ['100 paid', '100 pagados'], opened: ['Case opened', 'Caso abierto'], acknowledged: ['Acknowledged', 'Recibido'],
  frozen: ['Frozen', 'Congelado'], confirmed: ['Freeze confirmed', 'Congelamiento confirmado'], refused: ['Refused payment', 'Pago rechazado'],
  returned: ['900 returned', '900 devueltos'], closed: ['Case closed', 'Caso cerrado'],
}

const ROOM = { victim: 1000, thief: 1000, exchange: 100, hideout: 900 }
const WIDE: Layout = {
  width: 960, height: 560, radius: 2.7,
  places: {
    victim: { x: 24, y: 160, cols: 32, gap: 8 }, thief: { x: 344, y: 160, cols: 32, gap: 8 },
    exchange: { x: 672, y: 60, cols: 20, gap: 8 }, hideout: { x: 672, y: 200, cols: 32, gap: 8 },
  },
  necks: { 'hideout>victim': { x: 480, y: 660 } },
  room: ROOM,
}
const NARROW: Layout = {
  width: 360, height: 612, radius: 1.7,
  places: {
    victim: { x: 20, y: 44, cols: 40, gap: 5 }, thief: { x: 140, y: 226, cols: 40, gap: 5 },
    exchange: { x: 20, y: 404, cols: 20, gap: 5 }, hideout: { x: 84, y: 474, cols: 36, gap: 5 },
  },
  necks: { 'hideout>victim': { x: 460, y: 290 } },
  room: ROOM,
}
const dots = new Dots(find<HTMLCanvasElement>('#dots'), 1000, () => (innerWidth < 640 ? NARROW : WIDE), 'victim', find('#places'))
const DEPOSITED: [number, number] = [0, 100], MOVED: [number, number] = [100, 1000]

/** What the dots do when something reaches the ledger. */
const SHOW: Partial<Record<Transaction, () => void>> = {
  stolen: () => dots.send([0, 1000], 'thief', { paint: 'moving' }),
  moved: () => dots.send(MOVED, 'hideout'),
  deposited: () => dots.send(DEPOSITED, 'exchange'),
  frozen: () => dots.colour(MOVED, 'frozen'),
  refused: () => dots.shake(MOVED, -16),
  returned: () => dots.send(MOVED, 'victim', { paint: 'returned', takes: 2000 }),
}

const stage = find('#stage'), now = find('#now'), mode = find('#mode'), asked = find('#prompt'), result = find('#result'), problem = find('#problem')
const run = find<HTMLButtonElement>('#run'), own = find<HTMLButtonElement>('#own'), pause = find<HTMLButtonElement>('#pause')
const steps = Object.fromEntries([...document.querySelectorAll<HTMLElement>('#steps li')].map((item) => [item.dataset.step!, item]))
let running = false

/** The same story without the network, over and over, until someone starts the real one. */
async function preview(): Promise<void> {
  const scenes: [en: string, es: string, show: () => void, time: number][] = [
    ['1000 test dollars, safe with the victim', '1000 dólares de prueba, a salvo con la víctima', () => dots.reset('victim'), 1800],
    ['Someone steals them', 'Alguien los roba', SHOW.stolen!, 2900],
    ['The thief splits them between two accounts', 'El ladrón los reparte en dos cuentas', () => { SHOW.moved!(); SHOW.deposited!() }, 2900],
    ['Stroopline finds them, and the issuer freezes 900', 'Stroopline los encuentra y el emisor congela 900', () => { dots.colour(DEPOSITED, 'service'); SHOW.frozen!() }, 2400],
    ['The thief tries to move them: refused', 'El ladrón intenta moverlos: rechazado', SHOW.refused!, 2200],
    ['The issuer returns them to the victim', 'El emisor los devuelve a la víctima', SHOW.returned!, 5200],
  ]
  for (let next = 0; !running; next = (next + 1) % scenes.length) {
    const [en, es, show, time] = scenes[next]!
    now.replaceChildren(phrase(en, es))
    show()
    await dots.wait(time)
  }
}

const prompt: Prompt = (en, es, run) => new Promise((resolve) => {
  const box = el('div', { className: 'prompt' }, el('p', {}, phrase(en, es)), action(phrase('Open the wallet', 'Abrir la cartera'), async () => {
    const answer = await run()
    box.remove()
    resolve(answer)
  }))
  asked.replaceChildren(box)
  box.querySelector('button')!.focus()
})

const NOTES = {
  forged: () => phrase('A copy with one more stroop and a new hash: its signature is not valid', 'Una copia con un stroop de más y otra huella: su firma no es válida'),
  frozen: (amount: string, value = amount.replace(/\.0+$/, '')) => phrase(`The asset itself says ${value} are frozen`, `El propio activo dice que hay ${value} congelados`),
  refused: (value: string) => phrase(`Refused by the network: ${value}`, `Rechazado por la red: ${value}`),
}

async function play(getVictim: () => Promise<Signer | undefined>): Promise<void> {
  run.disabled = own.disabled = true
  problem.textContent = ''
  let current: HTMLElement | undefined
  try {
    const victim = await getVictim()
    // The Stellar SDK is large, so it loads only when someone starts.
    const { runTheft } = await import('../../demo/theft.ts')
    running = true
    dots.reset('victim')
    result.replaceChildren()
    for (const item of Object.values(steps)) {
      item.className = ''
      item.replaceChildren(item.firstElementChild!)
    }
    mode.classList.add('live')
    mode.replaceChildren(phrase('Live on Stellar testnet', 'En vivo en la testnet de Stellar'))
    if (stage.getBoundingClientRect().top > innerHeight / 2) stage.scrollIntoView()

    let contents = '', name = '', caseId = '', returned = ''
    for await (const event of runTheft(victim)) {
      if (event.kind === 'step') {
        current?.classList.replace('now', 'done')
        const item = current = steps[event.step]!
        item.className = 'now'
        const { en, es } = (item.firstElementChild as HTMLElement).dataset
        now.replaceChildren(phrase(en!, es!))
      } else if (event.kind === 'transaction') {
        if (event.what === 'returned') returned = event.hash
        SHOW[event.what]?.()
        const link = external(`https://stellar.expert/explorer/testnet/tx/${event.hash}`, '')
        link.append(phrase(...TRANSACTIONS[event.what]))
        current!.append(link)
      } else if (event.kind === 'traced') {
        dots.colour(DEPOSITED, 'service')
      } else if (event.kind === 'note') {
        current!.append(el('p', {}, NOTES[event.about](event.value)))
      } else if (event.kind === 'signed') {
        contents = writeCaseFile(event.file)
        name = `stroopline-${event.file.hash.slice(0, 8)}.case.json`
      } else if (event.kind === 'opened') {
        caseId = event.caseId
      } else if (event.kind === 'closed') {
        current!.classList.replace('now', 'done')
        now.replaceChildren(phrase('Done: 900 of the 1000 are back with the victim', 'Listo: 900 de los 1000 volvieron a la víctima'))
        // The map opens it from here. It stays in this tab.
        sessionStorage.setItem('case', JSON.stringify({ contents, caseId, returned }))
        const open = el('a', { className: 'button', href: './app.html#mine' }, phrase('Open this case and check it', 'Abrir este caso y comprobarlo'))
        const file = readCaseFile(contents)
        const deposit = whoCanAct(file.case).find(a => a.step === 'locate-orders' && a.who === 'service')
        const claim = action(phrase('Copy request for the remaining 100', 'Copiar solicitud por los 100 pendientes'), async () => {
          if (!deposit) return
          await navigator.clipboard.writeText(request(deposit, file.case, file.hash))
          claim.querySelector('button')!.replaceChildren(phrase('Copied', 'Copiado'))
        }, 'quiet')
        const proof = external('https://stellar.expert/explorer/testnet/tx/' + returned, '')
        proof.append(phrase('View the return payment', 'Ver la transacción de devolución'))
        result.replaceChildren(
          el('h2', {}, phrase('900 of the 1000 are back with the victim', '900 de los 1000 volvieron a la víctima')),
          el('p', {}, phrase(
            `The registry confirmed the freeze ${event.frozenAfterTheft} seconds after the theft, and ${event.frozen} after the case was opened. The other 100 reached the simulated exchange, and the case has the payment and the memo to claim them.`,
            `El registro confirmó el congelamiento ${event.frozenAfterTheft} segundos después del robo, y ${event.frozen} después de abrirse el caso. Los otros 100 llegaron a la casa de cambio simulada, y el caso tiene el pago y el memo para reclamarlos.`,
          )),
          el('p', { className: 'small' }, phrase(
            'One program played every part, so these seconds say nothing about how fast a real issuer answers.',
            'Un solo programa hizo todos los papeles, así que estos segundos no dicen cuánto tarda un emisor real.',
          )),
          el('p', {}, proof),
          el('div', { className: 'actions' }, open, deposit ? claim : '',
            action(phrase('Recovery bundle', 'Expediente portátil'), async () =>
              download(name.replace('.case.', '.recovery.'), writeRecovery(file, [returned], caseId)), 'quiet'),
            action(phrase('Original case', 'Caso original'), async () => download(name, contents), 'quiet')),
        )
      }
      // On a low screen the list scrolls by itself, so the step that is happening stays in sight.
      if (current?.closest('.script')!.clientHeight) current.scrollIntoView({ block: 'nearest' })
    }
  } catch (error) {
    if (current) {
      current.className = 'failed'
      now.replaceChildren(phrase('It stopped halfway', 'Se detuvo a medio camino'))
      if (error instanceof Unconfirmed) {
        current.append(el('p', { className: 'problem', role: 'alert' }, messageOf(error)),
          external('https://stellar.expert/explorer/testnet/tx/' + error.hash, say('Check on Stellar Expert', 'Comprobar en Stellar Expert')))
        return
      }
      current.append(el('p', { className: 'problem', role: 'alert' }, `${messageOf(error)}. `, phrase(
        'Only test money was involved. Press “Try it live” to start again from zero.', 'Solo había dinero de prueba. Pulsa «Pruébalo en vivo» para empezar de cero.',
      )))
    } else problem.textContent = messageOf(error)
  } finally {
    asked.replaceChildren()
    run.disabled = own.disabled = false
  }
}

run.onclick = () => play(async () => undefined)
own.onclick = () => play(async () => (await import('./wallet.ts')).victimWithWallet(prompt))

function setPause(still: boolean): void {
  dots.setStill(still)
  pause.replaceChildren(still ? phrase('Play movement', 'Activar movimiento') : phrase('Pause movement', 'Pausar movimiento'))
}
pause.onclick = () => setPause(!dots.still)
setPause(dots.still)
void preview()
// Whoever pressed the button on the first page has already asked for it. Once, not again when the page is reloaded.
if (location.hash === '#run') {
  history.replaceState(null, '', location.pathname)
  run.click()
}

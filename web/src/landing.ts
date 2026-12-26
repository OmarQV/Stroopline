import './landing.css'
import type { TheftEvent } from '../../demo/theft.ts'
import type { Signer } from '../../demo/testnet.ts'
import { action, download, el, external, find, messageOf } from './dom.ts'
import type { Prompt } from './wallet.ts'

const TRANSACTIONS: Record<Extract<TheftEvent, { kind: 'transaction' }>['what'], string> = {
  prepared: 'Accounts', issued: 'Test dollar', stolen: 'Theft', moved: '900 moved', deposited: '100 paid', opened: 'Case opened',
  acknowledged: 'Acknowledged', frozen: 'Frozen', confirmed: 'Freeze confirmed', refused: 'Refused payment', returned: '900 returned', closed: 'Case closed',
}

const stage = find('#stage'), flow = find('#flow'), list = find('#steps'), result = find('#result'), problem = find('#problem')
const run = find<HTMLButtonElement>('#run'), own = find<HTMLButtonElement>('#own')
let current: HTMLElement

const prompt: Prompt = (text, run) => new Promise((resolve) => {
  const box = el('div', { className: 'prompt' }, el('p', {}, text), action('Open the wallet', async () => {
    const answer = await run()
    box.remove()
    resolve(answer)
  }))
  current.append(box)
  box.querySelector('button')!.focus()
})

async function play(getVictim: () => Promise<Signer | undefined>): Promise<void> {
  run.disabled = own.disabled = true
  problem.textContent = ''
  let running = false
  try {
    const victim = await getVictim()
    // The Stellar SDK is large, so it loads only when someone starts.
    const { runTheft, STEPS } = await import('../../demo/theft.ts')
    const { writeCaseFile } = await import('../../engine/src/index.ts')
    running = true
    flow.className = 'flow'
    result.replaceChildren()
    const items = Object.fromEntries(Object.entries(STEPS).map(([step, title]) => [step, el('li', {}, el('span', {}, title))]))
    list.replaceChildren(...Object.values(items))
    stage.scrollIntoView({ block: 'start' })

    let contents = '', name = '', caseId = ''
    for await (const event of runTheft(victim)) {
      if (event.kind === 'step') {
        current?.classList.replace('now', 'done')
        current = items[event.step]!
        current.className = 'now'
      } else if (event.kind === 'transaction') {
        flow.classList.add(event.what)
        current.append(external(`https://stellar.expert/explorer/testnet/tx/${event.hash}`, TRANSACTIONS[event.what]))
      } else if (event.kind === 'note') {
        current.append(el('p', {}, event.text))
      } else if (event.kind === 'signed') {
        contents = writeCaseFile(event.file)
        name = `stroopline-${event.file.hash.slice(0, 8)}.case.json`
      } else if (event.kind === 'opened') {
        caseId = event.caseId
      } else if (event.kind === 'closed') {
        current.classList.replace('now', 'done')
        // The app page opens it from here. It stays in this tab.
        sessionStorage.setItem('case', JSON.stringify({ contents, caseId }))
        result.replaceChildren(
          el('h2', {}, '900 of the 1,000 are back with the victim'),
          el('p', {}, `The registry confirmed the freeze ${event.frozen} seconds after the case was opened. The other 100 reached the account that works like an exchange, and the case has the payment and the memo to claim them.`),
          el('p', { className: 'small' }, 'One program played every part, so these seconds say nothing about how fast a real issuer answers.'),
          el('div', { className: 'actions' },
            el('a', { className: 'button', href: './app.html#mine' }, 'Open this case and check it'),
            action('Download it', async () => download(name, contents), 'quiet'),
          ),
        )
      }
    }
  } catch (error) {
    if (running) {
      current.className = 'failed'
      current.append(el('p', { className: 'problem', role: 'alert' }, `${messageOf(error)}. Only test money was involved. Press “Try it live” to start again from zero.`))
    } else problem.textContent = messageOf(error)
  } finally {
    run.disabled = own.disabled = false
  }
}

run.onclick = () => play(async () => undefined)
own.onclick = () => play(async () => (await import('./wallet.ts')).victimWithWallet(prompt))

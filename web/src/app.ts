import cases from '../../fixtures/cases.json'
import aquaLogo from './logos/aquarius.png'
import yieldLogo from './logos/yieldblox.png'
import aquarius from '../../fixtures/aquarius.json?url'
import mercadoBitcoin from '../../fixtures/mercado-bitcoin.json?url'
import yieldblox from '../../fixtures/yieldblox.json?url'
import { REGISTRY, findCase, lookupIdentity, matchRecord, type LinkedRecord } from '../../demo/registry.ts'
import {
  buildCase, checkFile, FixtureSource, hashCase, HorizonSource, hashesIn, readEvidence, recheck, theftIn, toHex, type Case, type Network, type TraceInput,
} from '../../engine/src/index.ts'
import { evidence } from './evidence.ts'
import { caseView } from './case-view.ts'
import { connected } from './connect.ts'
import { el, external, find, loading, messageOf, Said } from './dom.ts'
import { say } from './lang.ts'
import { sea } from './scenery.ts'
import { onSearch } from './shell.ts'
import { when } from './words.ts'

const output = find('#output'), checking = find('#checking')
const SAVED = { yieldblox, 'mercado-bitcoin': mercadoBitcoin, aquarius }

/** Shows the last thing asked for, even if an earlier one answers later. */
let asked = 0, again = () => {}
async function show(waiting: () => string, work: () => Promise<(Node | string)[]>): Promise<void> {
  const turn = ++asked
  again = () => void show(waiting, work)
  checking.hidden = true
  output.replaceChildren(loading(waiting()))
  const nodes = await work().catch((error) => [el('p', { className: 'problem', role: 'alert' }, messageOf(error))])
  if (turn !== asked) return
  output.replaceChildren(...nodes)
  const network = output.querySelector<HTMLElement>('[data-network]')?.dataset.network
  if (network) find<HTMLSelectElement>('#start [name=network]').value = network
}

const withoutSignature = async (subject: Case, about: (Node | string)[] = [], name = '') => caseView({ case: subject, hash: await hashCase(subject), signature: null }, about, thefts(name))
/** The real thefts that come with the page: the one that is open, and a list with what happened in each. */
function thefts(current: string): HTMLElement[] {
  const named = (name: string) => {
    const { title, titleEs, about, aboutEs } = cases[name as keyof typeof cases], [who, day] = say(title, titleEs).split(', ') as [string, string]
    return { who, day, what: say(about, aboutEs) }
  }
  const emblem = (name: string) => {
    const logo = name === 'aquarius' ? aquaLogo : name === 'yieldblox' ? yieldLogo : null
    return el('span', { className: 'tile' }, logo ? el('img', { src: logo, alt: '', width: 26, height: 26 }) :
      el('i', { className: `icon ${name}` }))
  }
  const list = el('nav', { id: 'thefts', className: 'box thefts', popover: 'auto', ariaLabel: say('Real thefts of 2026', 'Robos reales de 2026') },
    el('p', { className: 'small' }, say('Real thefts on Stellar in 2026, from public data. To follow another one, choose Trace and paste its transaction.', 'Robos reales en Stellar en 2026, con datos públicos. Para seguir otro, elige Rastrear y pega su transacción.')),
    ...Object.keys(cases).map((name) => {
      const { who, day, what } = named(name), link = el('a', { href: `#${name}`, onclick: () => list.hidePopover() }, emblem(name), el('span', {}, el('b', {}, who), day, el('span', {}, what)))
      if (name === current) link.ariaCurrent = 'page'
      return link
    }))
  const open = current ? named(current) : { who: say('Real thefts', 'Robos reales'), day: say('Three examples', 'Tres ejemplos') }
  return [el('button', { type: 'button', className: 'quiet current', popoverTargetElement: list }, emblem(current || 'map'),
    el('span', {}, open.who, el('small', {}, current ? say(`Real theft, ${open.day}`, `Robo real, ${open.day}`) : open.day))), list]
}
const check = (state: 'yes' | 'no' | 'open', text: string) => el('li', { className: state }, text)

async function openFile(contents: string, lab?: { payments: string[]; registryId: string }): Promise<(Node | string)[]> {
  const { file, references } = readEvidence(contents)
  const refs = references ?? lab
  const { hashMatches, signature, signedByVictim } = await checkFile(file)
  const checks = el('ul', { className: 'checks' },
    check(hashMatches ? 'yes' : 'no', hashMatches ? say('Nobody changed it after its hash was written', 'Nadie lo cambió después de escribir su huella') : say('It was changed after its hash was written', 'Lo cambiaron después de escribir su huella')),
    signature === 'missing' ? check('no', say('Nobody signed it', 'Nadie lo firmó'))
      : signature === 'invalid' ? check('no', say('Its signature is not valid for these contents', 'Su firma no es válida para este contenido'))
        : signedByVictim ? check('yes', say('Signed with the key of the account that lost the money', 'Firmado con la clave de la cuenta que perdió el dinero'))
          : check('no', say(`Signed with the key of another account: ${file.signature!.account}`, `Firmado con la clave de otra cuenta: ${file.signature!.account}`)),
  )
  const notice = el('section', { className: 'notice' }, el('h2', {}, say('Can you trust this file?', '¿Puedes confiar en este archivo?')), checks)
  if (!hashMatches || signature === 'invalid') return [notice]
  const ledger = check('open', say(`Repeating it on ${file.case.network}, from public data`, `Repitiéndolo en ${file.case.network}, con datos públicos`))
  checks.append(ledger)
  HorizonSource.open(file.case.network, file.case.asOfLedger).then((source) => recheck(source, file.case)).then(({ differences, changes }) => {
    ledger.replaceWith(
      differences.length === 0 ? check('yes', say('The ledger gives the same case', 'El ledger da el mismo caso'))
        : check('no', say(
          `The ledger does not give this case. First difference, in ${differences[0]!.where}: the case says ${differences[0]!.inCase}, the ledger ${differences[0]!.onLedger}`,
          `El ledger no da este caso. Primera diferencia, en ${differences[0]!.where}: el caso dice ${differences[0]!.inCase} y el ledger ${differences[0]!.onLedger}`,
        )),
      ...changes.map(({ account, what, inCase, today }) => check('open', say(
        `Changed since: ${what} of ${account.slice(0, 8)}…, from “${inCase}” to “${today}”`,
        `Cambió desde entonces: ${CHANGED[what]} de ${account.slice(0, 8)}…, de «${inSpanish(inCase)}» a «${inSpanish(today)}»`,
      ))),
    )
  }, (error) => ledger.replaceWith(check('open', `${say('Could not repeat it', 'No se pudo repetir')}. ${messageOf(error)}`)))
  let record: LinkedRecord | undefined
  const id = refs?.registryId
  if (id && signature === 'valid' && signedByVictim && file.case.network === 'testnet') {
    const found = await findCase(id).catch(() => null)
    const identity = found && matchRecord(file, found)
    if (found && identity) record = { id, found, identity }
  }
  if (id) checks.append(record ? check('yes', say('Registry matches file, reporter, account and Stellar asset.',
    'El registro coincide con el archivo, el denunciante, la cuenta y el activo Stellar.')) :
    check('open', say('Registry unavailable or unmatched. Its events are excluded.', 'Registro no disponible o sin coincidencia. Se excluyen sus eventos.')))
  return [notice, await caseView(file, [], thefts(''), refs ? { ...refs, record } : undefined)]
}

/** What the engine says about a change, for the Spanish page. */
const CHANGED = { balance: 'el saldo', freeze: 'el congelamiento', label: 'la etiqueta', issuer: 'el emisor' }
const inSpanish = (state: string) => state.replace('not frozen', 'sin congelar').replace('frozen by', 'congelado por').replace('its issuer and the validators', 'su emisor y los validadores').replace('its issuer', 'su emisor').replace('the validators', 'los validadores')

const STATUS = () => ({
  Open: say('open', 'abierto'), Acknowledged: say('acknowledged', 'recibido'), Frozen: say('frozen', 'congelado'), Closed: say('closed', 'cerrado'),
})

async function registered(id: string): Promise<Node[]> {
  const found = await findCase(id)
  if (!found) throw new Said(say('There is no case with that number in the testnet registry', 'No hay ningún caso con ese número en el registro de testnet'))
  const { status, case_hash, opened_at, acknowledged_at, freeze_confirmed_at, closed_at } = found
  const identity = await lookupIdentity(found)
  const at = (text: string, time?: bigint) => time !== undefined && check('yes', `${text}: ${when(new Date(Number(time) * 1000).toISOString())} UTC`)
  const notice = el('section', { className: 'notice' },
    el('h2', {}, `Testnet · ${STATUS()[status.tag]}`),
    el('p', { className: 'small hash' }, found.registryAddress === REGISTRY ?
      say('Active registry', 'Registro activo') + ' · Verified Build · ' : say('Original registry · ', 'Registro original · '),
      external('https://stellar.expert/explorer/testnet/contract/' + found.registryAddress, found.registryAddress)),
    el('p', { className: 'small hash' }, say('Reporter', 'Denunciante'), ' · ', found.reporter),
    el('p', { className: 'small hash' }, say('Account', 'Cuenta'), ' · ', found.account),
    el('p', { className: 'small hash' }, identity ? 'SAC · ' : say('Contract · ', 'Contrato · '), found.asset),
    el('p', { className: 'small hash' }, say('Responder', 'Responsable'), ' · ', found.responder),
    el('p', { className: identity ? 'small hash' : 'problem' }, identity?.asset ??
      say('Unverified contract. Freeze details are untrusted.', 'Contrato sin verificar. El congelamiento requiere revisión.')),
    !identity?.issuerResponds && el('p', { className: 'problem' }, say('Responder not verified as issuer.', 'Responsable sin verificar como emisor.')),
    el('ul', { className: 'checks' }, at(say('Opened', 'Abierto'), opened_at),
      at(identity?.issuerResponds ? say('Acknowledged by the issuer', 'Recibido por el emisor') :
        say('Acknowledged by designated responder', 'Recibido por el responsable designado'), acknowledged_at),
      identity && at(say('Freeze confirmed by the asset itself', 'Congelamiento confirmado por el propio activo'), freeze_confirmed_at),
      at(say('Closed', 'Cerrado'), closed_at)),
    status.tag === 'Closed' && el('p', {}, say('Closed by the reporter. Check the payment separately for a refund.', 'Cerrado por el denunciante. Comprueba la devolución en su transacción.')),
    el('p', { className: 'small hash' }, `${say('SHA-256 of the case', 'SHA-256 del caso')}: ${toHex(case_hash)}`),
  )
  notice.dataset.network = 'testnet'
  return [notice]
}

const field = (form: FormData, name: string) => String(form.get(name)).trim()

find<HTMLFormElement>('#follow').onsubmit = (event) => {
  event.preventDefault()
  const form = new FormData(event.currentTarget as HTMLFormElement)
  history.pushState(null, '', '#followed')
  follow(field(form, 'network') as Network, async () => ({
    victims: [field(form, 'victim')], receiver: field(form, 'receiver'), since: new Date(`${field(form, 'since')}Z`).toISOString(),
  }))
}

/** Reads the network as it is now. */
function follow(network: Network, question: (source: HorizonSource) => Promise<TraceInput>): void {
  void show(() => say(
    'Following the money. This can take a minute if many accounts are involved.', 'Siguiendo el dinero. Puede tardar un minuto si hay muchas cuentas.',
  ), async () => {
    const active = asked
    const source = await HorizonSource.open(network)
    const input = await question(source)
    const progress = output.querySelector('.waiting')
    if (active === asked && progress) progress.lastChild!.textContent = say('Reading transfers and balances…', 'Leyendo transferencias y saldos…')
    return [await withoutSignature(await buildCase(source, input), [say('Checked ', 'Consultado el '), when(new Date().toISOString()), ' UTC. '])]
  })
}

const traceBox = find('#trace-box')
onSearch(address => {
  traceBox.hidePopover()
  go(address)
})
find('#trace-box a').onclick = () => traceBox.hidePopover()
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    traceBox.showPopover()
    find('#start input').focus()
  }
})
sea(find<HTMLCanvasElement>('#checking canvas'))

// Someone was watching a case and its money moved.
addEventListener('follow', (event) => {
  const { network, input } = (event as CustomEvent<Case>).detail
  history.pushState(null, '', '#moved')
  follow(network, async () => input)
})

find<HTMLInputElement>('#check input').onchange = (event) => {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  // A second check of the same file must still fire change after a network failure.
  input.value = ''
  history.pushState(null, '', '#file')
  void show(() => say('Reading the file', 'Leyendo el archivo'), async () => openFile(await file.text()))
}

find<HTMLFormElement>('#lookup').onsubmit = (event) => {
  event.preventDefault()
  const id = field(new FormData(event.currentTarget as HTMLFormElement), 'id')
  history.pushState(null, '', '#registry')
  void show(() => say('Asking the registry', 'Preguntando al registro'), () => registered(id))
}

/** Opens an address of this page, also when it is the one already open. */
function go(address: string): void {
  if (location.hash === `#${address}`) open()
  else location.hash = address
}

/**
 * #aquarius, #yieldblox and #mercado-bitcoin open a saved case, and the first is what a new visitor sees. #mainnet=<transactions>
 * follows a theft, so a search can be shared. #mine opens the case the live theft has just written. #check has the forms.
 */
function open(): void {
  traceBox.hidePopover()
  const address = location.hash.slice(1), [network, transactions] = address.split('=')
  for (const link of document.querySelectorAll('.rail a[href^="#"]')) link.ariaCurrent = (link.getAttribute('href') === '#check') === (address === 'check') ? 'page' : null
  if (address === 'check') {
    asked++
    output.replaceChildren()
    checking.hidden = false
    again = () => {}
    const proof = find('#demo-proof')
    if (!proof.childElementCount) {
      void fetch(aquarius).then(r => r.json()).then(data => buildCase(new FixtureSource(data), cases.aquarius.input))
        .then(evidence).then(node => proof.replaceChildren(node)).catch(error => { proof.textContent = messageOf(error) })
    }
  } else if (network === 'mainnet' || network === 'testnet') {
    follow(network, async (source) => {
      const hashes = hashesIn(transactions ?? '')
      if (!hashes.length) throw new Said(say('There is no transaction there. It is 64 characters, digits and the letters a to f.', 'Ahí no hay ninguna transacción. Son 64 caracteres: números y letras de la a a la f.'))
      return theftIn(source, hashes)
    })
  } else if (address === 'example') {
    void show(() => say('Checking the signed testnet example', 'Comprobando el ejemplo firmado de testnet'), async () => {
      const response = await fetch('./lab.recovery.json')
      if (!response.ok) throw new Said(say('Example unavailable.', 'Ejemplo no disponible.'))
      return openFile(await response.text())
    })
  } else if (address === 'mine') {
    const saved = sessionStorage.getItem('case')
    if (!saved) return void show(() => '', async () => [el('p', { className: 'empty' }, say('Run the live theft in the lab to get a case here.', 'Ejecuta el robo en vivo del laboratorio para tener un caso aquí.'))])
    const { contents, caseId, returned } = JSON.parse(saved) as { contents: string; caseId: string; returned?: string }
    void show(() => say('Reading the case', 'Leyendo el caso'), async () => {
      return openFile(contents, { registryId: caseId, payments: returned ? [returned] : [] })
    })
  } else {
    const name = Object.hasOwn(SAVED, address) ? address as keyof typeof SAVED : 'aquarius'
    void show(() => say('Following the money', 'Siguiendo el dinero'), async () => {
      const { source, input } = cases[name]
      const fixture = await (await fetch(SAVED[name])).json()
      return [await withoutSignature(await buildCase(new FixtureSource(fixture), input), [
        external(source, say('What was reported about it', 'Lo que se publicó sobre él')), say(`. Public data saved on ${when(fixture.savedAt).slice(0, 10)}. `, `. Datos públicos guardados el ${when(fixture.savedAt).slice(0, 10)}. `),
      ], name)]
    })
  }
}
window.onhashchange = open
open()
addEventListener('language', () => again())

// Most people who connect a wallet here are the ones who lost the money.
addEventListener('wallet', () => {
  const victim = find<HTMLInputElement>('#follow [name=victim]')
  victim.value ||= connected()
})

import './shell.ts'
import cases from '../../fixtures/cases.json'
import aquarius from '../../fixtures/aquarius.json?url'
import mercadoBitcoin from '../../fixtures/mercado-bitcoin.json?url'
import yieldblox from '../../fixtures/yieldblox.json?url'
import { findCase } from '../../demo/registry.ts'
import {
  buildCase, checkFile, FixtureSource, hashCase, HorizonSource, hashesIn, readCaseFile, recheck, theftIn, toHex, type Case, type Network, type TraceInput,
} from '../../engine/src/index.ts'
import { caseView } from './case-view.ts'
import { connected } from './connect.ts'
import { el, external, find, messageOf, Said } from './dom.ts'
import { say } from './lang.ts'
import { when } from './words.ts'

const output = find('#output')
const SAVED = { yieldblox, 'mercado-bitcoin': mercadoBitcoin, aquarius }

/** Shows the last thing asked for, even if an earlier one answers later. */
let asked = 0, again = () => {}
async function show(waiting: () => string, work: () => Promise<(Node | string)[]>): Promise<void> {
  const turn = ++asked
  again = () => void show(waiting, work)
  output.replaceChildren(el('p', { role: 'status', className: 'waiting' }, waiting()))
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
    check(hashMatches ? 'yes' : 'no', hashMatches ? say('Nobody changed it after its hash was written', 'Nadie lo cambió después de escribir su huella') : say('It was changed after its hash was written', 'Lo cambiaron después de escribir su huella')),
    signature === 'missing' ? check('no', say('Nobody signed it', 'Nadie lo firmó'))
      : signature === 'invalid' ? check('no', say('Its signature is not valid for these contents', 'Su firma no es válida para este contenido'))
        : signedByVictim ? check('yes', say('Signed with the key of the account that lost the money', 'Firmado con la clave de la cuenta que perdió el dinero'))
          : check('no', say(`Signed with the key of another account: ${file.signature!.account}`, `Firmado con la clave de otra cuenta: ${file.signature!.account}`)),
  )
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
  return [el('h2', {}, say('Can you trust this file?', '¿Puedes confiar en este archivo?')), checks, await caseView(file)]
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
  const at = (text: string, time?: bigint) => time !== undefined && check('yes', `${text}: ${when(new Date(Number(time) * 1000).toISOString())} UTC`)
  return [
    el('h2', {}, `${say('In the registry', 'En el registro')}: ${STATUS()[status.tag]}`),
    el('ul', { className: 'checks' }, at(say('Opened', 'Abierto'), opened_at),
      at(say('Acknowledged by the issuer', 'Recibido por el emisor'), acknowledged_at),
      at(say('Freeze confirmed by the asset itself', 'Congelamiento confirmado por el propio activo'), freeze_confirmed_at),
      at(say('Closed', 'Cerrado'), closed_at)),
    el('p', { className: 'small hash' }, `${say('SHA-256 of the case', 'SHA-256 del caso')}: ${toHex(case_hash)}`),
  ]
}

const field = (form: FormData, name: string) => String(form.get(name)).trim()

find<HTMLFormElement>('#follow').onsubmit = (event) => {
  event.preventDefault()
  const form = new FormData(event.currentTarget as HTMLFormElement)
  follow(field(form, 'network') as Network, async () => ({
    victims: [field(form, 'victim')], receiver: field(form, 'receiver'), since: new Date(`${field(form, 'since')}Z`).toISOString(),
  }))
}

/** Reads the network as it is now. */
function follow(network: Network, question: (source: HorizonSource) => Promise<TraceInput>): void {
  void show(() => say(
    'Following the money. This can take a minute if many accounts are involved.', 'Siguiendo el dinero. Puede tardar un minuto si hay muchas cuentas.',
  ), async () => {
    const source = await HorizonSource.open(network)
    return [await withoutSignature(await buildCase(source, await question(source)))]
  })
}

find<HTMLFormElement>('#start').onsubmit = (event) => {
  event.preventDefault()
  const form = new FormData(event.currentTarget as HTMLFormElement)
  const hashes = hashesIn(field(form, 'transactions'))
  follow(field(form, 'network') as Network, async (source) => {
    if (!hashes.length) throw new Said(say('There is no transaction there. It is 64 characters, digits and the letters a to f.', 'Ahí no hay ninguna transacción. Son 64 caracteres: números y letras de la a a la f.'))
    return theftIn(source, hashes)
  })
}

// Someone was watching a case and its money moved.
addEventListener('follow', (event) => {
  const { network, input } = (event as CustomEvent<Case>).detail
  follow(network, async () => input)
})

find<HTMLInputElement>('#check input').onchange = (event) => {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) void show(() => say('Reading the file', 'Leyendo el archivo'), async () => openFile(await file.text()))
}

find<HTMLFormElement>('#lookup').onsubmit = (event) => {
  event.preventDefault()
  const id = field(new FormData(event.currentTarget as HTMLFormElement), 'id')
  void show(() => say('Asking the registry', 'Preguntando al registro'), () => registered(id))
}

/** #yieldblox, #mercado-bitcoin and #aquarius open a saved case. #mine opens the one the live theft has just written. */
function fromAddress(): void {
  const name = location.hash.slice(1)
  if (name === 'yieldblox' || name === 'mercado-bitcoin' || name === 'aquarius') {
    void show(() => say('Following the money', 'Siguiendo el dinero'), async () => {
      const { title, titleEs, source, input } = cases[name]
      const fixture = await (await fetch(SAVED[name])).json()
      return [
        el('h2', {}, say(title, titleEs)),
        el('p', {}, say(`From public data saved on ${when(fixture.savedAt).slice(0, 10)}.`, `Con datos públicos guardados el ${when(fixture.savedAt).slice(0, 10)}.`), ' ', external(source, say('What was reported about it', 'Lo que se publicó sobre él'))),
        await withoutSignature(await buildCase(new FixtureSource(fixture), input)),
      ]
    })
  } else if (name === 'mine') {
    const saved = sessionStorage.getItem('case')
    if (!saved) return output.replaceChildren(el('p', {}, say('Run the live theft on the first page to get a case here.', 'Ejecuta el robo en vivo de la primera página para tener un caso aquí.')))
    const { contents, caseId } = JSON.parse(saved) as { contents: string; caseId: string }
    void show(() => say('Reading the case', 'Leyendo el caso'), async () => [...await registered(caseId), ...await openFile(contents)])
  }
}
window.onhashchange = fromAddress
fromAddress()
addEventListener('language', () => again())

// Most people who connect a wallet here are the ones who lost the money.
addEventListener('wallet', () => {
  const victim = find<HTMLInputElement>('#follow [name=victim]')
  victim.value ||= connected()
})

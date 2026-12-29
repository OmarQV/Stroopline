/** What a case says, in plain sentences. No page here, so the tests run in Node. */
import { arrivedAfter, CLAIMABLE, XLM, type Action, type Case, type News, type Step } from '../../engine/src/index.ts'
import { amount, short } from '../../engine/src/report.ts'
import { say, spoken } from './lang.ts'

/** What can be done about a part of the money, in the order it is shown. */
export const STATES = ['moving', 'frozen', 'service', 'unknown', 'returned'] as const
export type State = (typeof STATES)[number]

export const nameOf = (state: State): string => ({
  moving: say('Can still move', 'Todavía se puede mover'),
  frozen: say('Frozen', 'Congelado'),
  service: say('Locate deposit', 'Localizar depósito'),
  unknown: say('The trail stops here', 'El rastro termina aquí'),
  returned: say('Back with the victim', 'De vuelta con la víctima'),
})[state]

export const STATE_OF: Record<Step, State> = {
  freeze: 'moving', watch: 'moving', 'claw-back': 'frozen', 'keep-frozen': 'frozen', 'frozen-by-vote': 'frozen', 'locate-orders': 'service', review: 'unknown', none: 'returned',
}

/** The XLM of the YieldBlox theft in thousandths, for the dots of the first page. A test compares them with what the engine finds. */
export const SHARES = { first: 736, second: 41, third: 8, changenow: 64, binance: 59, others: 10, converted: 82 }

export const roleName = (role: State | 'victim' | 'through'): string =>
  role === 'victim' ? say('Victim', 'Víctima') : role === 'through' ? say('Passed it on', 'Lo pasó a otra') : nameOf(role)

/** An address, short. Money left for someone to claim has none. */
export const who = (account: string): string => (account === CLAIMABLE ? say('Claimable balance', 'Saldo por reclamar') : short(account))
export const code = (asset: string): string => asset.split(':')[0]!
/** 1,000.5 instead of 1,000.5000000 */
export const tidy = (stroops: bigint): string => amount(stroops).replace(/\.?0+$/, '')
/** 45.1M instead of 45,068,274.3410911, for the places where the exact amount is next to it. */
export const brief = (stroops: bigint): string =>
  new Intl.NumberFormat(spoken(), { notation: 'compact', maximumFractionDigits: 1 }).format(Number(stroops) / 1e7)
export const when = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 19)}`

/** 14 h 51 min instead of 53460000 */
export function elapsed(milliseconds: number): string {
  const seconds = Math.round(milliseconds / 1000), minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60), days = Math.floor(hours / 24)
  const two = (big: number, unit: string, small: number, smaller: string) => `${big} ${unit}${small ? ` ${small} ${smaller}` : ''}`
  if (days) return two(days, say('d', 'd'), hours % 24, 'h')
  if (hours) return two(hours, 'h', minutes % 60, 'min')
  return minutes ? two(minutes, 'min', seconds % 60, 's') : `${seconds} s`
}

/** When the money got there, counted from the theft. */
export function arrival(action: Action, subject: Case): string | null {
  const after = arrivedAfter(subject, action)
  if (!after) return null
  const [first, last] = [elapsed(after.first), elapsed(after.last)]
  return first === last ? say(`It arrived ${first} after the theft.`, `Llegó ${first} después del robo.`)
    : say(`It arrived between ${first} and ${last} after the theft.`, `Llegó entre ${first} y ${last} después del robo.`)
}

/** Something that happened in an account of the case since it was read. */
export function newsLine(news: News): string {
  const account = short(news.account)
  if (news.kind === 'released') {
    const subject = code(news.asset) + ' · ' + account
    return subject + ' — ' + (news.by === 'issuer'
      ? say('Issuer authorization restored. Check other restrictions.', 'El emisor volvió a autorizar el saldo. Revisa otras restricciones.')
      : say('No longer listed under CAP-77. Check other restrictions.', 'Ya no figura en CAP-77. Revisa otras restricciones.'))
  }
  if (news.kind === 'frozen') {
    const by = news.by === 'issuer' ? say('its issuer', 'su emisor') : say('the validators', 'los validadores')
    return say(`${code(news.asset)} in ${account} was frozen by ${by}.`, `${code(news.asset)} en ${account} fue congelado por ${by}.`)
  }
  const { at, sent, received, to, memo } = news.movement
  const what = `${tidy(sent.stroops)} ${code(sent.asset)}`, time = `${when(at)} UTC`
  if (to === news.account) return say(`${time}: ${account} traded ${what} for ${tidy(received.stroops)} ${code(received.asset)}.`, `${time}: ${account} cambió ${what} por ${tidy(received.stroops)} ${code(received.asset)}.`)
  const target = `${short(to!)}${news.label ? ` (${news.label.name})` : ''}${memo ? `, memo ${memo}` : ''}`
  return say(`${time}: ${what} left ${account} for ${target}.`, `${time}: ${what} salieron de ${account} hacia ${target}.`)
}

export function advice({ step, who, name, certainty, asset, payments }: Action): string {
  const issuer = name ?? say('the issuer', 'el emisor'), aIssuer = name ? `a ${name}` : 'al emisor'
  const lookUp = payments.length === 1 ? say('this payment', 'este pago') : say(`these ${payments.length} payments`, `estos ${payments.length} pagos`)
  switch (step) {
    case 'freeze': return say(`Ask ${issuer} to freeze it now, before it moves again.`, `Pide ${aIssuer} que lo congele ya, antes de que se mueva otra vez.`)
    case 'claw-back': return say(`Ask ${issuer} to take it back. It is already frozen.`, `Pide ${aIssuer} que lo recupere. Ya está congelado.`)
    case 'keep-frozen': return say(`Ask ${issuer} to keep it frozen.`, `Pide ${aIssuer} que lo mantenga congelado.`)
    case 'watch': return asset === XLM
      ? say('XLM has no issuer. Only a vote of Stellar’s validators can freeze it, and they keep that for large thefts. Watch the account, and warn exchanges before it reaches them.', 'El XLM no tiene emisor. Solo un voto de los validadores de Stellar puede congelarlo, y lo reservan para robos grandes. Vigila la cuenta y avisa a las casas de cambio antes de que les llegue.')
      : say('Its issuer cannot freeze it. Watch the account, and warn exchanges before it reaches them.', 'Su emisor no puede congelarlo. Vigila la cuenta y avisa a las casas de cambio antes de que les llegue.')
    case 'frozen-by-vote': return say('Stellar’s validators froze this account by a vote. It stays there until they vote again.', 'Los validadores de Stellar congelaron esta cuenta con un voto. Se queda ahí hasta que voten otra vez.')
    case 'locate-orders':
      if (who === 'issuer') return say(`The tokens went back to their issuer. Ask it about ${lookUp}.`, `Los tokens volvieron a su emisor. Pregúntale por ${lookUp}.`)
      if (certainty === 'labelled') return say(`Ask ${name} to look up ${lookUp}.`, `Pide a ${name} que busque ${lookUp}.`)
      return say(
        `This account is used the way exchanges use theirs, but nobody has confirmed it. Find out who runs it and ask about ${lookUp}.`,
        `Esta cuenta se usa como las de una casa de cambio, pero nadie lo ha confirmado. Averigua quién la maneja y pregunta por ${lookUp}.`,
      )
    case 'review': return say('Someone has to look at where it went from here.', 'Alguien tiene que revisar adónde fue desde aquí.')
    case 'none': return say('Nothing to do.', 'No hay nada que hacer.')
  }
}

export const otherMoneyIn = (stroops: bigint): string =>
  say(`The same balance holds ${tidy(stroops)} that is not part of the report.`, `El mismo saldo tiene ${tidy(stroops)} que no son parte del reporte.`)
/** A payment can mix reported and other money. Whoever received it knows it by its whole amount. */
const partOf = (reported: bigint, paid: bigint) => (reported === paid ? '' : say(` (${amount(reported)} of it reported)`, ` (${amount(reported)} de eso, reportado)`))

/** Ready to paste into an email or a support form. */
export function request(action: Action, subject: Case, hash: string): string {
  const none = say('none', 'ninguno'), missing = say('not recorded', 'sin registrar')
  return [
    say(`Reported theft on Stellar ${subject.network}`, `Robo reportado en Stellar ${subject.network}`),
    '',
    `${amount(action.stroops)} ${action.asset}`,
    `${say('Account', 'Cuenta')}: ${action.account}`,
    advice(action),
    ...(action.otherMoney ? [otherMoneyIn(action.otherMoney)] : []),
    ...(action.payments.length ? ['', say('Payments:', 'Pagos:')] : []),
    ...action.payments.map(({ at, stroops, paid, memo, tx, operation }) =>
      `- ${when(at)} UTC, ${amount(paid)} ${code(action.asset)}${partOf(stroops, paid)}, memo ${memo ?? none}, ${say('operation', 'operación')} ${operation ?? missing}, ${say('transaction', 'transacción')} ${tx ?? missing}`),
    '',
    `${say('Taken from', 'Salió de')} ${subject.input.victims.join(', ')}`,
    `${say('First received by', 'Lo recibió primero')} ${subject.input.receiver}`,
    say(`Read up to ledger ${subject.asOfLedger}. SHA-256 of the case: ${hash}`, `Leído hasta el ledger ${subject.asOfLedger}. SHA-256 del caso: ${hash}`),
    say('This is a report, not an accusation. Check it yourself:', 'Esto es un reporte, no una acusación. Compruébalo tú mismo:') + ' https://github.com/OmarQV/Stroopline',
  ].join('\n')
}

/** What can be wrong with the transaction someone pastes, as the engine says it. */
const PROBLEMS: [english: RegExp, spanish: string][] = [
  [/^Could not confirm transaction (\S+) on testnet$/, 'No se pudo confirmar la transacción $1 en testnet. Comprueba su estado antes de iniciar otro caso'],
  [/^No transaction to start from$/, 'No hay ninguna transacción para empezar'],
  [/^Transaction (\S+) is not on this network$/, 'La transacción $1 no está en esta red. Revisa si es de Mainnet o de Testnet'],
  [/^Transaction (\S+) failed, so it moved nothing$/, 'La transacción $1 falló, así que no movió nada'],
  [/^Nobody received money in these transactions$/, 'Nadie recibió dinero en estas transacciones'],
  [/^These transactions paid (\S+) accounts \((.*)\)\. Open one case for each$/, 'Estas transacciones pagaron a $1 cuentas ($2). Abre un caso para cada una'],
  [/^The money went to a contract, (\S+)\. Start from the transaction where an account got it$/, 'El dinero fue a un contrato, $1. Empieza por la transacción en que una cuenta lo recibió'],
]
export function problemInSpanish(text: string): string {
  const [english, spanish] = PROBLEMS.find(([pattern]) => pattern.test(text)) ?? []
  return english ? text.replace(english, spanish!) : `Detalle técnico, en inglés: ${text}`
}

/** What a case says, in plain sentences. No page here, so the tests run in Node. */
import { XLM, type Action, type Case, type Step } from '../../engine/src/index.ts'
import { amount } from '../../engine/src/report.ts'

export const STATES = {
  moving: 'Can still move',
  frozen: 'Frozen by its issuer',
  service: 'Someone can look it up',
  unknown: 'The trail stops here',
  returned: 'Back with the victim',
} as const
export type State = keyof typeof STATES

export const STATE_OF: Record<Step, State> = {
  freeze: 'moving', watch: 'moving', 'claw-back': 'frozen', 'keep-frozen': 'frozen', 'locate-orders': 'service', review: 'unknown', none: 'returned',
}

export const code = (asset: string): string => asset.split(':')[0]!
/** 1,000.5 instead of 1,000.5000000 */
export const tidy = (stroops: bigint): string => amount(stroops).replace(/\.?0+$/, '')
export const when = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 19)}`

export function advice({ step, who, name, certainty, asset, payments }: Action): string {
  const issuer = name ?? 'the issuer'
  const lookUp = payments.length === 1 ? 'this payment' : `these ${payments.length} payments`
  switch (step) {
    case 'freeze': return `Ask ${issuer} to freeze it now, before it moves again.`
    case 'claw-back': return `Ask ${issuer} to take it back. It is already frozen.`
    case 'keep-frozen': return `Ask ${issuer} to keep it frozen.`
    case 'watch': return `${asset === XLM ? 'Nobody can freeze XLM' : 'Its issuer cannot freeze it'}. Watch the account, and warn exchanges before it reaches them.`
    case 'locate-orders':
      if (who === 'issuer') return `The tokens went back to their issuer. Ask it about ${lookUp}.`
      if (certainty === 'labelled') return `Ask ${name} to look up ${lookUp}.`
      return `This account is used the way exchanges use theirs, but nobody has confirmed it. Find out who runs it and ask about ${lookUp}.`
    case 'review': return 'Someone has to look at where it went from here.'
    case 'none': return 'Nothing to do.'
  }
}

/** Ready to paste into an email or a support form. */
export function request(action: Action, subject: Case, hash: string): string {
  return [
    `Reported theft on Stellar ${subject.network}`,
    '',
    `${amount(action.stroops)} ${action.asset}`,
    `Account: ${action.account}`,
    advice(action),
    ...(action.payments.length ? ['', 'Payments:'] : []),
    ...action.payments.map(({ at, stroops, memo, tx }) =>
      `- ${when(at)} UTC, ${amount(stroops)} ${code(action.asset)}, memo ${memo ?? 'none'}, transaction ${tx ?? 'not recorded'}`),
    '',
    `Taken from ${subject.input.victim}`,
    `First received by ${subject.input.receiver}`,
    `Read up to ledger ${subject.asOfLedger}. SHA-256 of the case: ${hash}`,
    'This is a report, not an accusation. Check it yourself: https://github.com/OmarQV/Stroopline',
  ].join('\n')
}

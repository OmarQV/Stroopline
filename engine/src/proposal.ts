import { whoCanAct } from './actions.ts'
import { formatStroops } from './amounts.ts'
import type { Case } from './case.ts'
import { MINIMUM_SHARE } from './trace.ts'
import { ageAtIncident } from './review.ts'
import { freezeEntry } from './vote.ts'

/** Conservative triage policy, not a Stellar protocol rule. */
export const REVIEW_DAYS = 30

export interface Proposal {
  accounts: string[]
  /** What the validators vote on, as base64 XDR. */
  entry: string
  /** Draft in the form Stellar uses for these votes. A person has to finish it and answer for it. */
  document: string
}

/**
 * Asks Stellar's validators to freeze the accounts where no issuer can act.
 * Null when there is none, or when what is left there is too little to follow.
 * Services are never in it: their accounts hold money of many people.
 */
export function proposeFreeze(subject: Case, hash: string): Proposal | null {
  if (subject.network !== 'mainnet') return null
  const taken = (asset: string) => subject.balances.filter((b) => b.asset === asset).reduce((sum, b) => sum + b.received + b.convertedIn, 0n)
  const actions = whoCanAct(subject)
  const held = actions.filter(({ who, asset, stroops }) => who === 'validators' && stroops * MINIMUM_SHARE >= taken(asset))
  const candidates = [...new Set(subject.holdings.map(({ account }) => account))].filter((account) => held.some((part) => part.account === account))
  const accounts = candidates.filter(account => {
    const record = subject.review?.accounts.find(a => a.account === account)
    const age = record && ageAtIncident(record, subject)
    return age != null && age < REVIEW_DAYS
  })
  if (accounts.length === 0) return null

  const money = (stroops: bigint, asset: string) => `${formatStroops(stroops)} ${asset}`
  const reasons = accounts.flatMap((account) => [
    `### Freeze ${account}`, '',
    ...subject.review!.accounts.filter(a => a.account === account).map(a =>
      `Created ${a.created}. ${a.priorOperations} operations before the first reported payment. Verify ownership and unrelated balances before a vote.`),
    ...actions.filter(part => part.account === account && part.otherMoney !== null).map(({ asset, stroops, otherMoney }) =>
      `It holds ${money(stroops, asset)} of the reported funds${otherMoney ? `, and ${money(otherMoney, asset)} that is not part of the report` : ''}.`),
    '', 'Reported funds that arrived there:', '',
    ...subject.movements.filter(({ from, to }) => to === account && from !== account).map(({ at, from, received, tx }) =>
      `- ${at}: ${money(received.stroops, received.asset)} from ${from}, transaction ${tx}`),
    '',
  ])
  const elsewhere = actions.filter(({ step }) => step === 'locate-orders').map(({ account, asset, stroops, name, payments }) =>
    `- ${name ?? 'No public name'}, ${account}: ${money(stroops, asset)} in ${payments.length} payment${payments.length === 1 ? '' : 's'}`)

  const entry = freezeEntry(accounts)
  const { victims, receiver, since } = subject.input
  const document = [
    '## Preamble', '', '```',
    'SLP: To be assigned', 'Title: <Name of the incident>', 'Authors: <Who answers for this proposal>', 'Status: Draft', 'Created: <Date>',
    '```', '',
    '## Summary', '',
    `This proposal freezes ${accounts.length === 1 ? 'one account entry' : `${accounts.length} account entries`} with the mechanism of CAP-0077.`, '',
    '## Background', '',
    '<What happened, who confirmed it and who asks for the freeze, with links.>', '',
    `The funds left ${victims.join(', ')} for ${receiver} from ${since} on. They were followed on public ledger data up to ledger ${subject.asOfLedger}.`, '',
    '## Goals Alignment', '',
    '<Why a network vote is justified here. Freezing accounts by vote is exceptional.>', '',
    '## Proposed Settings', '',
    'A `CONFIG_SETTING_FROZEN_LEDGER_KEYS_DELTA` configuration upgrade, with these keys in `keysToFreeze`:', '', '```',
    ...accounts.map((account) => `LedgerKey ACCOUNT ${account}`),
    '```', '', 'The full base64 XDR encoded `ConfigSettingEntry` value:', '', '```', entry, '```', '',
    'The `keysToUnfreeze` value is empty. This proposal does not add any transaction to `freezeBypassTxs`.', '',
    '## Settings Change Rationale', '',
    ...reasons,
    ...candidates.filter(a => !accounts.includes(a)).map(a => `- Review manually (creation missing or at least ${REVIEW_DAYS} days old): ${a}`),
    ...(elsewhere.length ? ['### Not proposed', '', 'These accounts also received reported funds. They belong to services, or are used like one, and may hold money of other people. Their operators have to be asked instead:', '', ...elsewhere, ''] : []),
    '## Security and Operational Considerations', '',
    'A frozen account cannot be the source of any transaction or operation, so what it holds beyond the reported funds stops too. A later upgrade with the same keys in `keysToUnfreeze` reverses it. This proposal does not say how the funds would be returned.', '',
    '## How to check this list', '',
    `It was derived from a case file with SHA-256 \`${hash}\`. Anyone with that file can repeat it from the public ledger and get the same keys:`, '',
    '```bash', 'git clone https://github.com/OmarQV/Stroopline && cd Stroopline && npm install', 'npm run case:verify <case file>', 'npm run case:propose <case file>', '```', '',
    'The case shows where the funds went. It does not prove that they were stolen, or who controls an account.',
  ].join('\n') + '\n'
  return { accounts, entry, document }
}

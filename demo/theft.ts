/** A whole theft on testnet: the stolen payment, the case, the freeze and the money back. */
import { Asset, AuthClawbackEnabledFlag, AuthRevocableFlag, Claimant, Keypair, Operation } from '@stellar/stellar-sdk'
import { buildCase, checkFile, formatStroops, fromHex, hashCase, toHex, whoCanAct, type Case, type CaseFile } from '../engine/src/index.ts'
import { amount } from '../engine/src/report.ts'
import { matchRecord, openRegistry, REGISTRY, SEP58_REGISTRY, send } from './registry.ts'
import { build, horizon, ledgerReady, NETWORK, prepare, Rejected, withKey, type Signer } from './testnet.ts'

export const STOLEN = '1000', MOVED = '900', DEPOSITED = '100', ORDER = 'order 48151', DOLLAR = 'TESTUSD'

/** In order. */
export const STEPS = {
  prepare: 'Create the accounts and a test dollar that its issuer can freeze and claw back',
  theft: `${STOLEN} ${DOLLAR} leave the victim's account, and the thief moves them on`,
  trace: 'Follow the money and see who can act',
  sign: 'The victim signs the case',
  open: 'The victim opens the case in the registry',
  freeze: 'The issuer sees it and freezes the account',
  confirm: 'Someone with no part in the case asks the registry to check the freeze',
  escape: 'The thief tries to move the money',
  return: 'The issuer claws the money back and returns it to the victim',
  close: 'The victim closes the case',
} as const

export type Happened =
  | 'prepared' | 'issued' | 'stolen' | 'moved' | 'deposited' | 'opened' | 'acknowledged' | 'frozen' | 'confirmed' | 'refused' | 'returned' | 'closed'

export type TheftEvent =
  | { kind: 'step'; step: keyof typeof STEPS }
  | { kind: 'accounts'; accounts: Record<'victim' | 'issuer' | 'thief' | 'hideout' | 'exchange', string> }
  | { kind: 'transaction'; what: Happened; hash: string }
  | { kind: 'note'; about: 'forged' | 'frozen' | 'refused'; text: string; value: string }
  | { kind: 'traced'; case: Case }
  | { kind: 'signed'; file: CaseFile }
  | { kind: 'opened'; caseId: string }
  /** Seconds after the case was opened, and from the theft to the confirmed freeze. */
  | { kind: 'closed'; acknowledged: number; frozen: number; closed: number; frozenAfterTheft: number; paidAfterTheft: number; returned: bigint }

function must(condition: unknown, otherwise: string): asserts condition {
  if (!condition) throw new Error(otherwise)
}

/** Runs it, and stops at the first thing that is not as expected. Without a victim it creates one. */
export async function* runTheft(own?: Signer, registryId: typeof REGISTRY | typeof SEP58_REGISTRY = REGISTRY): AsyncGenerator<TheftEvent> {
  const did = (what: Happened, { hash }: { hash: string }): TheftEvent => ({ kind: 'transaction', what, hash })
  // Disposable accounts. Their keys live only while this runs.
  const issuerKey = Keypair.random(), thiefKey = Keypair.random(), hideoutKey = Keypair.random(), exchangeKey = Keypair.random()
  const issuer = withKey(issuerKey), thief = withKey(thiefKey), hideout = withKey(hideoutKey), exchange = withKey(exchangeKey)
  const victim = own ?? withKey(Keypair.random())
  const dollar = new Asset(DOLLAR, issuer.address)

  yield { kind: 'step', step: 'prepare' }
  await horizon.friendbot(issuer.address).call()
  const setup = await build(issuer.address, [
    Operation.setOptions({ setFlags: AuthRevocableFlag | AuthClawbackEnabledFlag }),
    // The first open also extends the instance TTL. Leave room for rent and the
    // trustline reserve on the disposable reporter. Never fund a user's wallet.
    ...[...(own ? [] : [victim]), thief, hideout, exchange].map(({ address }) => Operation.createAccount({
      destination: address, startingBalance: address === victim.address ? '100' : '20',
    })),
    ...[thief, hideout, exchange].map(({ address }) => Operation.changeTrust({ asset: dollar, source: address })),
    // SEP-29: this account asks for a memo with every payment, as exchanges do.
    Operation.manageData({ name: 'config.memo_required', value: '1', source: exchange.address }),
    // Waits for the victim, so that the next transaction needs no signature but theirs.
    Operation.createClaimableBalance({ asset: dollar, amount: STOLEN, claimants: [new Claimant(victim.address)] }),
  ])
  setup.sign(thiefKey, hideoutKey, exchangeKey)
  yield did('prepared', await issuer.send(setup))
  yield did('issued', await issuer.send(await prepare(await build(issuer.address, [Operation.createStellarAssetContract({ asset: dollar })]))))
  yield {
    kind: 'accounts',
    accounts: { victim: victim.address, issuer: issuer.address, thief: thief.address, hideout: hideout.address, exchange: exchange.address },
  }

  yield { kind: 'step', step: 'theft' }
  const stolen = await victim.send(await build(victim.address, [
    Operation.changeTrust({ asset: dollar }),
    Operation.claimClaimableBalance({ balanceId: setup.getClaimableBalanceId(setup.operations.length - 1) }),
    Operation.payment({ destination: thief.address, asset: dollar, amount: STOLEN }),
  ]))
  yield did('stolen', stolen)
  yield did('moved', await thief.send(await build(thief.address, [Operation.payment({ destination: hideout.address, asset: dollar, amount: MOVED })])))
  yield did('deposited', await thief.send(await build(thief.address, [Operation.payment({ destination: exchange.address, asset: dollar, amount: DEPOSITED })], ORDER)))

  yield { kind: 'step', step: 'trace' }
  const subject = await buildCase(await ledgerReady(), { victims: [victim.address], receiver: thief.address, since: stolen.at })
  must(subject.balances.every(({ unexplained }) => unexplained === 0n), 'Some of the money is unexplained')
  const target = whoCanAct(subject).find((action) => action.step === 'freeze')
  must(target, 'There is nothing to freeze')
  yield { kind: 'traced', case: subject }

  yield { kind: 'step', step: 'sign' }
  const hash = await hashCase(subject)
  const file: CaseFile = { case: subject, hash, signature: await victim.signCase(hash) }
  const check = await checkFile(file)
  must(check.hashMatches && check.signature === 'valid' && check.signedByVictim, 'The signed case does not verify')
  yield { kind: 'signed', file }
  const forged = structuredClone(file)
  forged.case.balances[0]!.received += 1n
  forged.hash = await hashCase(forged.case)
  must((await checkFile(forged)).signature === 'invalid', 'A tampered case passed as signed')
  yield { kind: 'note', about: 'forged', text: 'A copy with one stroop more and a new hash: its signature is not valid', value: '' }

  yield { kind: 'step', step: 'open' }
  const registry = await openRegistry(registryId)
  const report = {
    reporter: victim.address, case_hash: fromHex(hash), asset: dollar.contractId(NETWORK), account: target.account, responder: issuer.address,
  }
  const opened = await send(victim, (options) => registry.open(report, options))
  const caseId = { case_id: opened.value }
  yield did('opened', opened)
  yield { kind: 'opened', caseId: toHex(opened.value) }

  yield { kind: 'step', step: 'freeze' }
  yield did('acknowledged', await send(issuer, (options) => registry.acknowledge(caseId, options)))
  yield did('frozen', await issuer.send(await build(issuer.address, [
    Operation.setTrustLineFlags({ trustor: target.account, asset: dollar, flags: { authorized: false } }),
  ])))

  yield { kind: 'step', step: 'confirm' }
  const confirmed = await send(exchange, (options) => registry.confirm_freeze(caseId, options))
  yield did('confirmed', confirmed)
  yield { kind: 'note', about: 'frozen', text: `The asset itself says ${amount(confirmed.value)} ${DOLLAR} are frozen`, value: amount(confirmed.value) }

  yield { kind: 'step', step: 'escape' }
  const escape = await build(hideout.address, [Operation.payment({ destination: thief.address, asset: dollar, amount: MOVED })])
  const refused = await hideout.send(escape).catch((error) => error)
  if (!(refused instanceof Rejected && refused.codes.includes('op_src_not_authorized'))) {
    throw refused instanceof Error ? refused : new Error('The money moved after the freeze')
  }
  yield did('refused', refused)
  yield { kind: 'note', about: 'refused', text: `Refused by the network: ${refused.codes.join(', ')}`, value: refused.codes.join(', ') }

  yield { kind: 'step', step: 'return' }
  const recovered = formatStroops(target.stroops)
  const repayment = await issuer.send(await build(issuer.address, [
    Operation.clawback({ asset: dollar, from: target.account, amount: recovered }),
    Operation.payment({ destination: victim.address, asset: dollar, amount: recovered }),
  ]))
  yield did('returned', repayment)

  yield { kind: 'step', step: 'close' }
  yield did('closed', await send(victim, (options) => registry.close(caseId, options)))
  const closed = (await registry.get(caseId, {})).result.unwrap()
  must(matchRecord(file, closed)?.issuerResponds && closed.frozen_amount === target.stroops,
    'The asset, account, reporter, responder or frozen balance does not match the signed case')
  must(closed.status.tag === 'Closed' && toHex(closed.case_hash) === hash, 'The registry does not show the case as closed')
  const after = (time?: bigint) => Number(time! - closed.opened_at)
  yield {
    kind: 'closed', acknowledged: after(closed.acknowledged_at), frozen: after(closed.freeze_confirmed_at), closed: after(closed.closed_at),
    paidAfterTheft: (Date.parse(repayment.at) - Date.parse(stolen.at)) / 1000,
    frozenAfterTheft: Number(closed.freeze_confirmed_at) - Date.parse(stolen.at) / 1000, returned: target.stroops,
  }
}

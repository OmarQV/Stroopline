import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCase, recheck, type Case } from '../src/index.ts'
import { EXCHANGE, FRIEND, MIDDLE, THIEF, VICTIM, exchange, input, ledger, pay } from './ledger.ts'

const steps = [
  pay(FRIEND, THIEF, '5', 'USD:GISSUER'),
  pay(VICTIM, THIEF, '50', 'USD:GISSUER'),
  pay(THIEF, EXCHANGE, '15', 'USD:GISSUER', 'order-1'),
  pay(THIEF, MIDDLE, '10', 'USD:GISSUER'),
]
const balances = { [THIEF]: { 'USD:GISSUER': '30' }, [MIDDLE]: { 'USD:GISSUER': '10' }, GISSUER: {} }
const issuer = { home_domain: 'issuer.example', flags: { auth_revocable: true } }
const world = { labels: exchange, fields: { GISSUER: issuer } }
const build = () => buildCase(ledger(steps, balances, world), input)

test('an untouched ledger gives the same case', async () => {
  assert.deepEqual(await recheck(ledger(steps, balances, world), await build()), { differences: [], changes: [] })
})

test('what happened later is a change, not a mistake in the case', async () => {
  const today = ledger([...steps, pay(MIDDLE, EXCHANGE, '10', 'USD:GISSUER')], { ...balances, [MIDDLE]: { 'USD:GISSUER': '0' } }, {
    labels: { [EXCHANGE]: { name: 'Exchange', tags: ['exchange', 'verified'] }, [MIDDLE]: { name: 'Reported thief', tags: ['malicious'] } },
    fields: { GISSUER: issuer, [`${THIEF} USD:GISSUER`]: { is_authorized: false } },
    asOfLedger: steps.length,
  })
  const { differences, changes } = await recheck(today, await build())

  assert.deepEqual(differences, [])
  assert.deepEqual(changes.filter(({ account }) => account !== EXCHANGE).map(({ account, what, today }) => [account, what, today]), [
    [THIEF, 'freeze', 'USD frozen by its issuer'],
    [MIDDLE, 'balance', '0.0000000 USD'],
    [MIDDLE, 'label', 'Reported thief (malicious)'],
  ])
})

test('a case that says something the ledger does not is caught', async () => {
  const lies: Record<string, (subject: Case) => void> = {
    'more money stolen': (subject) => { subject.balances[0]!.received += 1n },
    'another destination': (subject) => { subject.stops[0]!.account = FRIEND },
    'another memo': (subject) => { subject.stops[0]!.deliveries[0]!.memo = 'order-2' },
    'a hidden stop': (subject) => { subject.stops.pop() },
    'a hidden movement': (subject) => { subject.movements.pop() },
    'less money left': (subject) => { subject.holdings[0]!.held -= 1n },
    'a balance that was never there': (subject) => { subject.holdings[0]!.actual! += 1n },
    'a victim who was not robbed': (subject) => { subject.input.victims = [MIDDLE] },
    'one more victim': (subject) => { subject.input.victims.push(MIDDLE) },
    'a smaller payment': (subject) => { subject.stops[0]!.deliveries[0]!.paid -= 1n },
    'an earlier theft': (subject) => { subject.input.since = '2027-01-01T00:00:00.000Z' },
    'another engine': (subject) => { subject.engine = '9.9.9' },
  }
  for (const [lie, tell] of Object.entries(lies)) {
    const subject = await build()
    tell(subject)
    assert.notDeepEqual((await recheck(ledger(steps, balances, world), subject)).differences, [], lie)
  }
})

test('a false label, freeze or issuer power is shown next to what is true today', async () => {
  const subject = await build()
  subject.holdings.find(({ account }) => account === MIDDLE)!.label = { name: 'Big Exchange', tags: [] }
  subject.holdings[0]!.authorized = false
  subject.holdings[0]!.frozenByVote = true
  subject.powers[0]!.canClawBack = true
  const { changes } = await recheck(ledger(steps, balances, world), subject)
  assert.deepEqual(changes.map(({ what, inCase, today }) => [what, inCase, today]), [
    ['freeze', 'USD frozen by its issuer and the validators', 'USD not frozen'],
    ['label', 'Big Exchange ()', 'none'],
    ['issuer', 'issuer.example, can freeze, can claw back', 'issuer.example, can freeze, cannot claw back'],
  ])
})

test('refuses to compare with another ledger, and does not take a failure for an answer', async () => {
  const subject = await build()
  await assert.rejects(recheck(ledger(steps, balances, { ...world, asOfLedger: 1 }), subject), /up to ledger 4/)
  const source = ledger(steps, balances, world)
  source.history = async () => { throw new Error('connection lost') }
  await assert.rejects(recheck(source, subject), /connection lost/)
})

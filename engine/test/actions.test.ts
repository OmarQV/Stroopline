import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatStroops, issuerPowers, trace, whoCanAct, type Action, type Source, type TraceInput } from '../src/index.ts'
import { EXCHANGE, FRIEND, MIDDLE, THIEF, VICTIM, exchange, input, ledger, pay, units } from './ledger.ts'
import { realInput, realSource } from './real.ts'

async function actionsFor(source: Source, question: TraceInput): Promise<Action[]> {
  const result = await trace(source, question)
  const actions = whoCanAct({ ...result, powers: await issuerPowers(source, result) })
  for (const { asset, held, delivered } of result.balances) {
    const covered = actions.filter((action) => action.asset === asset).reduce((sum, action) => sum + action.stroops, 0n)
    assert.equal(covered, held + delivered, `every part of ${asset} needs an entry`)
  }
  return actions
}

test('each balance goes to whoever can stop it', async () => {
  const balance = (issuer: object, line: object) => actionsFor(ledger(
    [pay(FRIEND, THIEF, '3', 'USD:GISSUER'), pay(VICTIM, THIEF, '10', 'USD:GISSUER')],
    { [THIEF]: { 'USD:GISSUER': '13' }, GISSUER: {} },
    { fields: { GISSUER: { home_domain: 'issuer.example', flags: issuer }, [`${THIEF} USD:GISSUER`]: line } },
  ), input)
  const steps = async (issuer: object, line: object) => (await balance(issuer, line)).map(({ step, who, name }) => [step, who, name])

  assert.deepEqual(await steps({ auth_revocable: true }, {}), [['freeze', 'issuer', 'issuer.example']])
  assert.deepEqual(await steps({ auth_revocable: true }, { is_authorized: false }), [['keep-frozen', 'issuer', 'issuer.example']])
  assert.deepEqual(await steps({ auth_revocable: true }, { is_authorized: false, is_clawback_enabled: true }), [['claw-back', 'issuer', 'issuer.example']])
  assert.deepEqual(await steps({ auth_revocable: false }, {}), [['watch', 'validators', null]])
  assert.deepEqual((await actionsFor(ledger([pay(VICTIM, THIEF, '10')], { [THIEF]: { XLM: '10' } }, { frozenByVote: [THIEF] }), input)).map(({ step, who }) => [step, who]), [['frozen-by-vote', 'validators']])

  const [freeze] = await balance({ auth_revocable: true }, {})
  assert.equal(units(freeze!.stroops), '10')
  assert.equal(units(freeze!.otherMoney!), '3', 'the issuer must know the balance also holds other money')
})

test('a service that only the pattern suggests is never presented as confirmed', async () => {
  const actions = await actionsFor(ledger([
    pay(VICTIM, THIEF, '100'),
    pay(THIEF, EXCHANGE, '20', 'XLM', 'order-1'),
    pay(THIEF, MIDDLE, '30', 'XLM', 'order-2'),
    pay(THIEF, VICTIM, '10'),
  ], { [THIEF]: { XLM: '40' } }, { labels: exchange, data: { [MIDDLE]: { 'config.memo_required': 'MQ==' } } }), input)

  assert.deepEqual(actions.map(({ step, who, certainty, account }) => [step, who, certainty, account]), [
    ['locate-orders', 'service', 'unconfirmed', MIDDLE],
    ['locate-orders', 'service', 'labelled', EXCHANGE],
    ['watch', 'validators', 'observed', THIEF],
    ['none', 'nobody', 'observed', VICTIM],
  ])
  assert.deepEqual(actions[1]!.payments.map(({ memo }) => memo), ['order-1'])
})

test('Mercado Bitcoin: its issuer stopped the issued money, and the validators the XLM', async () => {
  const actions = await actionsFor(realSource('mercado-bitcoin'), realInput('mercado-bitcoin'))
  assert.deepEqual(actions.map(({ step, name, asset }) => [step, name, asset.split(':')[0]]), [
    ['keep-frozen', 'circle.com', 'USDC'],
    ['keep-frozen', 'circle.com', 'EURC'],
    ['frozen-by-vote', null, 'XLM'],
  ])
})

test('YieldBlox: ChangeNow gets 17 payments, each with the memo of its order', async () => {
  const actions = await actionsFor(realSource('yieldblox'), realInput('yieldblox'))
  const changeNow = actions.find(({ name }) => name === 'ChangeNow')!
  assert.equal(formatStroops(changeNow.stroops), '3920000.0000000')
  assert.equal(new Set(changeNow.payments.map(({ memo }) => memo)).size, 17)
  assert.ok(changeNow.payments.every(({ tx }) => tx !== null))
})

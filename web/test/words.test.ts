import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildCase, FixtureSource, whoCanAct, XLM, type Action, type Case } from '../../engine/src/index.ts'
import { amount } from '../../engine/src/report.ts'
import { speak } from '../src/lang.ts'
import { advice, request, tidy } from '../src/words.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const cases = JSON.parse(read('../../fixtures/cases.json'))
const open = (name: string): Promise<Case> => buildCase(new FixtureSource(JSON.parse(read(`../../fixtures/${name}.json`))), cases[name].input)
const yieldblox = await open('yieldblox'), mercadoBitcoin = await open('mercado-bitcoin')
const landing = read('../index.html')

test('the numbers on the first page are the ones the engine finds', () => {
  const xlm = yieldblox.balances.find(({ asset }) => asset === XLM)!
  for (const part of [xlm.received, xlm.held, xlm.delivered, xlm.convertedOut, xlm.fees, xlm.unexplained]) {
    assert.ok(landing.includes(`<td>${amount(part)}</td>`), amount(part))
  }
  const millions = (stroops: bigint) => (Number(stroops / 10_000_000n) / 1e6).toFixed(1)
  const actions = whoCanAct(yieldblox)
  const named = (name: string) => actions.find((action) => action.name === name)!
  assert.ok(landing.includes(`ChangeNow received ${millions(named('ChangeNow').stroops)} million in ${named('ChangeNow').payments.length} payments`))
  assert.ok(landing.includes(`Binance ${millions(named('Binance Deposits').stroops)} million in ${named('Binance Deposits').payments.length}.`))
  assert.equal(actions.filter(({ step, asset }) => step === 'watch' && asset === XLM).length, 3)

  const held = Object.fromEntries(whoCanAct(mercadoBitcoin).map(({ asset, stroops }) => [asset.split(':')[0], stroops]))
  const whole = (stroops: bigint) => tidy(stroops - stroops % 10_000_000n)
  assert.ok(landing.includes(`The issuer froze ${whole(held.USDC!)} USDC and ${whole(held.EURC!)} EURC`))
  assert.ok(landing.includes(`The ${millions(held.XLM!)} million XLM can move`))
})

test('a request carries every transaction and memo the service needs', () => {
  for (const action of whoCanAct(yieldblox).filter(({ step }) => step === 'locate-orders')) {
    const text = request(action, yieldblox, 'f'.repeat(64))
    assert.ok(text.includes(action.account))
    for (const { tx, memo } of action.payments) assert.ok(text.includes(`memo ${memo ?? 'none'}, transaction ${tx}`))
  }
})

test('nobody is asked to freeze what cannot be frozen, and a guess is said to be one', () => {
  const action: Action = {
    step: 'watch', who: 'nobody', name: null, certainty: 'observed', account: 'G', asset: XLM, stroops: 1n, otherMoney: 0n, payments: [],
  }
  assert.match(advice(action), /^Nobody can freeze XLM/)
  assert.match(advice({ ...action, asset: 'USD:G' }), /^Its issuer cannot freeze it/)
  assert.match(advice({ ...action, step: 'locate-orders', who: 'service', certainty: 'unconfirmed' }), /nobody has confirmed it/)
})

test('amounts lose their trailing zeros and nothing else', () => {
  assert.deepEqual([10_000_000_000n, 10_005_000_000n, 1n, 0n].map(tidy), ['1,000', '1,000.5', '0.0000001', '0'])
})

test('Spanish keeps the names and the counts', () => {
  speak('es')
  try {
    assert.equal(advice(whoCanAct(mercadoBitcoin).find(({ step }) => step === 'keep-frozen')!), 'Pide a circle.com que lo mantenga congelado.')
    assert.match(advice(whoCanAct(yieldblox).find(({ name }) => name === 'ChangeNow')!), /ChangeNow .*17 pagos/)
  } finally {
    speak('en')
  }
})

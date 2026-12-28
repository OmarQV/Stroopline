import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildCase, FixtureSource, whoCanAct, XLM, type Action, type Case } from '../../engine/src/index.ts'
import { amount } from '../../engine/src/report.ts'
import { speak } from '../src/lang.ts'
import { advice, brief, elapsed, newsLine, request, SHARES, tidy, problemInSpanish } from '../src/words.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const cases = JSON.parse(read('../../fixtures/cases.json'))
const open = (name: string): Promise<Case> => buildCase(new FixtureSource(JSON.parse(read(`../../fixtures/${name}.json`))), cases[name].input)
const yieldblox = await open('yieldblox'), mercadoBitcoin = await open('mercado-bitcoin')
const landing = read('../index.html')
const xlm = yieldblox.balances.find(({ asset }) => asset === XLM)!
const parts = whoCanAct(yieldblox).filter(({ asset }) => asset === XLM)
const named = (name: string) => parts.find((action) => action.name === name)!
const millions = (stroops: bigint) => (Number(stroops / 10_000_000n) / 1e6).toFixed(1)

test('every text of the pages has its Spanish', () => {
  const same = ['Stroopline', 'EN', 'ES', 'Mainnet', 'Testnet', 'ChangeNow', 'Binance']
  for (const page of ['index', 'app', 'lab'].map((name) => read(`../${name}.html`).replace(/<!--.*?-->|<script>.*?<\/script>/g, ''))) {
    for (const [, name] of page.matchAll(/ (title|placeholder|aria-label)="[A-Z][a-z]+ /g)) assert.ok(page.includes(`data-es-${name}="`), name)
    for (const [, tag, text] of page.matchAll(/<([^<>]+)>([^<>]*[A-Za-z][^<>]*)</g)) {
      if (!same.includes(text!.trim()) && !tag!.includes('translate="no"') && tag !== 'i') assert.match(tag!, /data-es="/, text)
    }
  }
})

test('the numbers on the first page are the ones the engine finds, in both languages', () => {
  for (const part of [xlm.received, xlm.held, xlm.delivered, xlm.convertedOut, xlm.fees, xlm.unexplained]) {
    assert.ok(landing.includes(`<td>${amount(part)}</td>`), amount(part))
  }
  const [change, binance] = [named('ChangeNow'), named('Binance Deposits')]
  const comma = (text: string) => text.replace('.', ',')
  const [received, held, toChange, toBinance, converted] = [xlm.received, xlm.held, change.stroops, binance.stroops, xlm.convertedOut].map(millions) as [string, string, string, string, string]
  for (const text of [
    `${received} million XLM leave`, `salen ${comma(received)} millones de XLM`,
    `${held} million still sit in three accounts`, `Quedan ${comma(held)} millones en tres cuentas`,
    `ChangeNow received ${toChange} million and Binance ${toBinance} million`, `ChangeNow recibió ${comma(toChange)} millones y Binance ${comma(toBinance)} millones`,
    `Another ${converted} million`, `Otros ${comma(converted)} millones`,
    `look up ${change.payments.length} payments and Binance ${binance.payments.length}`, `buscar ${change.payments.length} pagos y Binance ${binance.payments.length}`,
  ]) assert.ok(landing.includes(text), text)
})

test('the dots of the first page are thousandths of the money', () => {
  const [first, second, third, ...more] = parts.filter(({ step }) => step === 'frozen-by-vote').map(({ stroops }) => stroops)
  assert.equal(more.length, 0)
  const changenow = named('ChangeNow').stroops, binance = named('Binance Deposits').stroops
  const money = { first: first!, second: second!, third: third!, changenow, binance, others: xlm.delivered - changenow - binance, converted: xlm.convertedOut }
  // Whole dots first. The dots that are missing go to the parts that lost most.
  const exact = Object.entries(money).map(([name, stroops]) => ({ name, dots: Number(stroops) / Number(xlm.received) * 1000 }))
  const missing = 1000 - exact.reduce((sum, { dots }) => sum + Math.floor(dots), 0)
  const rounded = new Set(exact.toSorted((a, b) => b.dots % 1 - a.dots % 1).slice(0, missing).map(({ name }) => name))
  assert.deepEqual(SHARES, Object.fromEntries(exact.map(({ name, dots }) => [name, Math.floor(dots) + (rounded.has(name) ? 1 : 0)])))
  for (const [name, stroops] of Object.entries(money)) {
    const label = landing.split('\n').find((line) => line.includes(`data-place="${name}"`))!
    assert.ok(label.includes(`>${millions(stroops)} M<`), label)
  }
})

test('a request carries every transaction and memo the service needs', () => {
  for (const action of whoCanAct(yieldblox).filter(({ step }) => step === 'locate-orders')) {
    const text = request(action, yieldblox, 'f'.repeat(64))
    assert.ok(text.includes(action.account))
    for (const { tx, memo, operation } of action.payments) {
      assert.ok(operation)
      assert.ok(text.includes(`memo ${memo ?? 'none'}, operation ${operation}, transaction ${tx}`))
    }
  }
})

test('no issuer is asked to freeze what it cannot, and a guess is said to be one', () => {
  const action: Action = {
    step: 'watch', who: 'validators', name: null, certainty: 'observed', account: 'G', asset: XLM, stroops: 1n, otherMoney: 0n, payments: [],
  }
  assert.match(advice(action), /^XLM has no issuer\. Only a vote/)
  assert.match(advice({ ...action, asset: 'USD:G' }), /^Its issuer cannot freeze it/)
  assert.match(advice({ ...action, step: 'locate-orders', who: 'service', certainty: 'unconfirmed' }), /nobody has confirmed it/)
})

test('times are short', () => {
  assert.deepEqual([45_000, 90_000, 53_460_000, 7_200_000, 90_000_000].map(elapsed), ['45 s', '1 min 30 s', '14 h 51 min', '2 h', '1 d 1 h'])
})

test('news say what happened', () => {
  const account = `G${'A'.repeat(55)}`, to = `G${'B'.repeat(55)}`, money = { asset: XLM, stroops: 20_0000000n }
  const movement = { ...yieldblox.movements[0]!, at: '2026-12-06T16:58:38Z', from: account, to, sent: money, received: money, memo: '42' }
  assert.match(newsLine({ kind: 'moved', account, movement, label: { name: 'Exchange', tags: [] } }), /^2026-12-06 16:58:38 UTC: 20 XLM left GAAAAAAA….* for GBBBBBBB….*\(Exchange\), memo 42\.$/)
  assert.match(newsLine({ kind: 'moved', account, movement: { ...movement, to: account, received: { asset: 'USD:G', stroops: 1_0000000n } }, label: null }), /traded 20 XLM for 1 USD/)
  assert.match(newsLine({ kind: 'frozen', account, asset: XLM, by: 'validators' }), /was frozen by the validators/)
})

test('amounts lose their trailing zeros and nothing else', () => {
  assert.deepEqual([10_000_000_000n, 10_005_000_000n, 1n, 0n].map(tidy), ['1,000', '1,000.5', '0.0000001', '0'])
  assert.deepEqual([450_682_743_410_911n, 2_935_754_591n].map(brief), ['45.1M', '293.6'])
})

test('Spanish keeps the names and the counts', () => {
  speak('es')
  try {
    assert.equal(advice(whoCanAct(mercadoBitcoin).find(({ step }) => step === 'keep-frozen')!), 'Pide a circle.com que lo mantenga congelado.')
    assert.match(advice(named('ChangeNow')), /ChangeNow .*17 pagos/)
  } finally {
    speak('en')
  }
})

test('every problem with a pasted transaction is told in Spanish too', () => {
  const messages = [...readFileSync(new URL('../../engine/src/start.ts', import.meta.url), 'utf8').matchAll(/TraceError\([`'](.+)[`']\)/g)].map(([, text]) => text!.replace(/\$\{[^}]*\}/g, 'X'))
  assert.equal(messages.length, 6)
  for (const message of messages) assert.doesNotMatch(problemInSpanish(message), /inglés|\$\d/, message)
  assert.match(problemInSpanish('fetch failed'), /^Detalle técnico, en inglés: fetch failed$/)
})

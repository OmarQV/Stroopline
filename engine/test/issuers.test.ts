import assert from 'node:assert/strict'
import { test } from 'node:test'
import { issuerPowers, trace } from '../src/index.ts'
import { THIEF, VICTIM, input, ledger, pay } from './ledger.ts'
import { realInput, realSource } from './real.ts'

test('reads freezing from the issuer and clawback from the balance', async () => {
  const source = ledger([
    pay(VICTIM, THIEF, '5'),
    pay(VICTIM, THIEF, '5', 'OLD:GISSUER'),
    pay(VICTIM, THIEF, '5', 'NEW:GISSUER'),
    pay(VICTIM, THIEF, '5', 'FREE:GOTHER'),
  ], { [THIEF]: { XLM: '5', 'OLD:GISSUER': '5', 'NEW:GISSUER': '5', 'FREE:GOTHER': '5' }, GISSUER: {}, GOTHER: {} }, {
    fields: {
      GISSUER: { home_domain: 'issuer.example', flags: { auth_revocable: true, auth_clawback_enabled: true } },
      GOTHER: { flags: { auth_revocable: false } },
      [`${THIEF} NEW:GISSUER`]: { is_clawback_enabled: true },
    },
  })
  const powers = await issuerPowers(source, await trace(source, input))
  assert.deepEqual(powers.map((power) => [power.asset, power.homeDomain, power.canFreeze, power.canClawBack]), [
    ['OLD:GISSUER', 'issuer.example', true, false],
    ['NEW:GISSUER', 'issuer.example', true, true],
    ['FREE:GOTHER', null, false, false],
  ])
})

test('Mercado Bitcoin: Circle can freeze USDC and EURC but not take them back', async () => {
  const source = realSource('mercado-bitcoin')
  const powers = await issuerPowers(source, await trace(source, realInput('mercado-bitcoin')))
  assert.deepEqual(powers.map((power) => [power.asset.split(':')[0], power.homeDomain, power.canFreeze, power.canClawBack]), [
    ['USDC', 'circle.com', true, false],
    ['EURC', 'circle.com', true, false],
  ])
})

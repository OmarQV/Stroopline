import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCase, hashCase, readCaseFile, writeCaseFile, type CaseFile } from '../src/index.ts'
import { realInput, realSource } from './real.ts'

async function realFile(name: string): Promise<CaseFile> {
  const subject = await buildCase(realSource(name), realInput(name))
  return { case: subject, hash: await hashCase(subject), signature: null }
}

for (const name of ['mercado-bitcoin', 'yieldblox', 'aquarius']) {
  test(`${name}: a file that is written and read back is the same case`, async () => {
    const file = await realFile(name)
    const again = readCaseFile(writeCaseFile(file))
    assert.deepEqual(again, file)
    assert.equal(await hashCase(again.case), file.hash)
  })
}

test('a file with the wrong shape is refused, and the message says where', async () => {
  const good = writeCaseFile(await realFile('mercado-bitcoin'))
  const broken = (change: (file: any) => void) => {
    const file = JSON.parse(good)
    change(file)
    return () => readCaseFile(JSON.stringify(file))
  }
  assert.throws(() => readCaseFile('{'), /the file should be JSON/)
  assert.throws(() => readCaseFile('null'), /the file should be an object/)
  assert.throws(broken((file) => { file.case.version = 1 }), /case\.version should be 2/)
  assert.throws(broken((file) => { delete file.case.powers }), /case\.powers should be a list/)
  assert.throws(broken((file) => { file.case.balances[1].held = -5 }), /case\.balances\[1\]\.held should be a whole number of stroops/)
  assert.throws(broken((file) => { file.case.balances[1].held = '1.5' }), /case\.balances\[1\]\.held/)
  assert.throws(broken((file) => { file.case.movements[0].to = '<img src=x>' }), /case\.movements\[0\]\.to should be a Stellar address/)
  const typo = (value: string) => value.replace(/.$/, (last) => (last === 'A' ? 'B' : 'A'))
  assert.throws(broken((file) => { file.case.input.victims[0] = typo(file.case.input.victims[0]) }), /case\.input\.victims\[0\] should be a Stellar address/)
  assert.throws(broken((file) => { file.case.balances[1].asset = typo(file.case.balances[1].asset) }), /case\.balances\[1\]\.asset should be XLM or CODE:ISSUER/)
  assert.throws(broken((file) => { file.case.note = 'trust me' }), /case\.note should be absent/)
  assert.throws(() => readCaseFile(good.replace('{"case":{', '{"case":{"__proto__":{"held":"1"},')), /case\.__proto__ should be absent/)
})

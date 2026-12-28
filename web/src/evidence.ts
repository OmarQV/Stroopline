import { Keypair } from '@stellar/stellar-sdk'
import { checkFile, hashCase, signHash, type Case } from '../../engine/src/index.ts'
import { el, phrase } from './dom.ts'
import { tidy } from './words.ts'

/** A disposable demonstration signer. Never reads a visitor's wallet or edits a case. */
export async function sampleEvidence(subject: Case) {
  const hash = await hashCase(subject)
  const signature = signHash(hash, Keypair.random())
  const copy = structuredClone(subject)
  const item = copy.balances.find(b => b.received > 0n)!
  item.received += 1n
  const changed = await hashCase(copy)
  return { hash, changed, before: item.received - 1n, after: item.received, asset: item.asset,
    original: await checkFile({ case: subject, hash, signature }),
    altered: await checkFile({ case: copy, hash, signature }),
    rewritten: await checkFile({ case: copy, hash: changed, signature }),
  }
}

export async function evidence(subject: Case): Promise<HTMLElement> {
  const sample = await sampleEvidence(subject)
  const result = el('div', { className: 'evidence', ariaLive: 'polite' })
  const toggle = el('button', { type: 'button', className: 'quiet' })
  function draw(changed: boolean) {
    const status = changed ? sample.altered : sample.original
    const hash = changed ? sample.changed : sample.hash
    const valid = status.hashMatches && status.signature === 'valid'
    toggle.replaceChildren(changed ? phrase('Restore original', 'Restaurar original') : phrase('Change one stroop', 'Cambiar un stroop'))
    toggle.onclick = () => draw(!changed)
    result.replaceChildren(
      el('b', {}, tidy(changed ? sample.after : sample.before) + ' ' + sample.asset.split(':')[0]),
      el('code', { className: 'hash', title: hash }, hash),
      el('ul', { className: 'checks' }, el('li', { className: valid ? 'yes' : 'no' },
        valid ? phrase('Hash and sample signature match', 'Huella y firma de ejemplo válidas') : phrase('Hash changed. Signature invalid.', 'La huella cambió. Firma inválida.'))),
      changed && sample.rewritten.signature === 'invalid' ? phrase('Even a new hash fails the signature check.', 'Incluso con una huella nueva, falla la firma.') : '',
    )
  }
  draw(false)
  return el('div', { className: 'proof-demo' }, phrase('Aquarius · temporary demo key', 'Aquarius · clave temporal de ejemplo', 'small'), result, toggle)
}

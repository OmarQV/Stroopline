import { checkFile, readEvidence, recovery, type CaseFile } from '../../engine/src/index.ts'

export const operations = ['POST /verify', 'GET /cases/{id}/timeline', 'GET /recovery/{id}', 'POST /tickets'] as const
const id = 'ed58c621-44cf-41dc-8373-38e3242faf46'

export async function sampleFile(text: string) {
  const { file } = readEvidence(text)
  const result = await checkFile(file)
  if (file.case.network !== 'testnet' || file.hash !== 'a6bb754c7b571d53af40eb7f02f39a5804ea718b04b9c46978dffb4adec6f3f3' ||
      !result.hashMatches || !result.signedByVictim) throw Error('Invalid sample')
  return file
}

export function requestFor(operation: typeof operations[number], file: CaseFile, changed: boolean) {
  const path = operation.replace('{id}', id)
  if (operation === 'POST /verify') {
    const copy = structuredClone(file)
    if (changed) copy.case.balances[0]!.received += 1n
    return { path, body: { file: copy } }
  }
  return { path, body: operation === 'POST /tickets' ? { id } : undefined }
}

export async function simulate(operation: typeof operations[number], file: CaseFile, changed: boolean) {
  const { body } = requestFor(operation, file, changed)
  switch (operation) {
    case 'POST /verify': return checkFile(body!.file!)
    case 'GET /cases/{id}/timeline': return file.case.movements.toSorted((a, b) =>
      a.order[0] < b.order[0] ? -1 : a.order[0] > b.order[0] ? 1 : a.order[1] - b.order[1])
    case 'GET /recovery/{id}': return { unit: 'stroops', balances: recovery(file.case, []), receipts: [] }
    case 'POST /tickets': {
      const title = 'Review Stellar ' + file.case.network + ' · ' + file.hash.slice(0, 12)
      const description = 'Private review requested. Verify the original evidence before taking action.'
      return { title, description, draft: true, linear: 'https://linear.new?' + new URLSearchParams({ title, description }) }
    }
  }
}

const bytes = new TextEncoder()
export async function eventExample(kind: string, now = Date.now()) {
  const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  const time = String(Math.floor(now / 1000))
  const event = { id: crypto.randomUUID(), kind, resource: id, created_at: new Date(now).toISOString() }
  const body = JSON.stringify(event)
  const mac = await crypto.subtle.sign('HMAC', key, bytes.encode(time + '.' + body))
  const signature = Array.from(new Uint8Array(mac), n => n.toString(16).padStart(2, '0')).join('')
  const seen = new Set<string>()
  async function accept(raw: string, at = Date.now()) {
    if (Math.abs(Math.floor(at / 1000) - Number(time)) > 300) return 'expired'
    if (!await crypto.subtle.verify('HMAC', key, mac, bytes.encode(time + '.' + raw))) return 'invalid'
    if (seen.has(event.id)) return 'duplicate'
    seen.add(event.id)
    return 'accepted'
  }
  return { body, time, signature, id: event.id, accept }
}

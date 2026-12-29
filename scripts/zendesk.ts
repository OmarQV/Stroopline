import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

// Only a minimal review request leaves the operator's machine. Exclude all
// free text, account IDs, memos, payments and unverified recipient information.
const reference = z.object({
  format: z.literal('stroopline-ticket/1'),
  network: z.enum(['mainnet', 'testnet']),
  ledger: z.number().int().nonnegative(),
  caseHash: z.string().regex(/^[a-f0-9]{64}$/),
  excludedPayments: z.number().int().nonnegative(),
  targets: z.array(z.object({ payments: z.array(z.unknown()) })),
})
type Settings = { [key: string]: string | undefined; ZENDESK_SUBDOMAIN?: string; ZENDESK_EMAIL?: string; ZENDESK_API_TOKEN?: string }

export function prepareTicket(data: unknown, domain: string) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) throw new Error('Set ZENDESK_SUBDOMAIN to a single workspace name.')
  const result = reference.safeParse(data)
  if (!result.success) throw new Error('Expected an exported Stroopline .ticket.json file.')
  const { network, ledger, caseHash, excludedPayments, targets } = result.data
  const url = 'https://' + domain + '.zendesk.com/api/v2/tickets'
  const ticket = {
    external_id: 'stroopline-' + caseHash,
    subject: 'Stroopline · ' + network + ' · ' + caseHash.slice(0, 12),
    comment: { public: false, body: [
      'Internal review only. Verify the signed case separately before acting.',
      'Network: ' + network + ' / ledger ' + ledger,
      'Case SHA-256: ' + caseHash,
      'Deposits to review: ' + targets.reduce((n, t) => n + t.payments.length, 0),
      'Unverified payments excluded: ' + excludedPayments,
    ].join('\n') },
  }
  const body = JSON.stringify({ ticket })
  const confirmation = createHash('sha256').update(url + '\n' + body).digest('hex')
  return { url, body, confirmation }
}

export async function zendesk(data: unknown, env: Settings, confirm?: string, request = fetch) {
  const { url, body, confirmation } = prepareTicket(data, env.ZENDESK_SUBDOMAIN ?? '')
  if (confirm === undefined) return [url, JSON.stringify(JSON.parse(body), null, 2), 'Preview only. To create a ticket append --send ' + confirmation].join('\n')
  if (confirm !== confirmation) throw new Error('Destination or ticket changed. Preview again.')
  const { ZENDESK_EMAIL: email, ZENDESK_API_TOKEN: token } = env
  if (!email || !token || !z.email().safeParse(email).success) throw new Error('Missing Zendesk agent email or API token.')
  const auth = Buffer.from(email + '/token:' + token).toString('base64')
  const response = await request(url, {
    method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + auth, 'Idempotency-Key': confirmation },
  })
  if (response.status !== 201) throw new Error('Zendesk HTTP ' + response.status + '. Check the workspace before retrying.')
  const { ticket } = z.object({ ticket: z.object({ id: z.number().int().positive() }) }).parse(await response.json())
  return new URL('/agent/tickets/' + ticket.id, url).href
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  if (args.length !== 1 && !(args.length === 3 && args[1] === '--send' && args[2])) {
    console.error('Usage: npm run ticket:zendesk -- file.ticket.json [--send preview-code]')
    process.exitCode = 1
  } else {
    try {
      const data: unknown = JSON.parse(readFileSync(args[0]!, 'utf8'))
      console.log(await zendesk(data, process.env, args[2]))
    } catch (error) {
      // Never log the input file, credentials, response body or request options.
      console.error(error instanceof Error && error.constructor === Error ? error.message :
        'Could not complete request. Check the file, workspace and ticket list before retrying.')
      process.exitCode = 1
    }
  }
}

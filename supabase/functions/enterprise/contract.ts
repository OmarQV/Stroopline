export const base = 'https://nsanajedxdrhmwhhyfjp.supabase.co/functions/v1/enterprise/v1'
export const endpoints = [
  ['GET', 'usage', 'Read plan, organization, role and monthly usage'],
  ['POST', 'trace', 'Trace a Stellar transaction without saving it'],
  ['POST', 'verify', 'Check file integrity and signer locally on the server'],
  ['GET', 'cases', 'List cases in this workspace'],
  ['POST', 'cases', 'Store an immutable case file once per digest'],
  ['GET', 'cases/{id}', 'Read the original evidence and associated receipts'],
  ['GET', 'cases/{id}/timeline', 'List movements in ledger order'],
  ['GET', 'recovery/{id}', 'Reconcile amounts in stroops per asset'],
  ['POST', 'recovery/{id}', 'Attach eligible direct payments by transaction hash'],
  ['GET', 'reports/{id}', 'Download the evidence as a case file'],
  ['POST', 'tickets', 'Prepare a minimal private ticket draft'],
  ['GET', 'watch', 'List Testnet payment watches'],
  ['POST', 'watch', 'Watch a funded Testnet account from now on'],
  ['DELETE', 'watch/{id}', 'Remove a watch'],
  ['GET', 'events', 'Read recent events and delivery status'],
  ['GET', 'webhooks', 'Inspect the approved destination status'],
  ['POST', 'webhooks', 'Switch delivery to the approved destination on or off'],
  ['GET', 'keys', 'List key metadata'],
  ['POST', 'keys', 'Issue a 90-day API key, shown only once'],
  ['DELETE', 'keys/{id}', 'Revoke an API key'],
  ['GET', 'audit', 'Read the latest 100 access decisions'],
] as const

export function route(method: string, path: string) {
  for (const [verb, template] of endpoints) {
    if (method !== verb) continue
    const id = template.includes('{id}') ? path.split('/')[1] : null
    if (id !== null && (!id || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))) continue
    if (path !== template.replace('{id}', id || '')) continue
    const name = template.endsWith('timeline')
      ? 'timeline'
      : template === 'cases/{id}'
        ? 'case'
        : template.split('/')[0]
    return { action: verb + ' ' + name, target: id }
  }
}

const hex = { type: 'string', pattern: '^[0-9a-f]{64}$' }
const file = {
  type: 'object',
  required: ['case', 'hash', 'signature'],
  properties: { case: { type: 'object' }, hash: hex, signature: { type: ['object', 'null'] } },
}
const schemas: Record<string, Record<string, unknown>> = {
  trace: { transaction: hex, network: { enum: ['testnet', 'mainnet'] } },
  verify: { file },
  cases: { file },
  'recovery/{id}': { transaction: hex },
  tickets: { id: { type: 'string', format: 'uuid' } },
  watch: { address: { type: 'string', pattern: '^G[A-Z2-7]{55}$' } },
  webhooks: { enabled: { type: 'boolean' } },
  keys: { label: { type: 'string', maxLength: 48 }, role: { enum: ['viewer', 'analyst'] } },
}
export function openapi() {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const [method, path, summary] of endpoints) {
    const props = schemas[path] || {}
    const op = {
      summary,
      parameters: path.includes('{id}')
        ? [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }]
        : [],
      requestBody:
        method !== 'POST'
          ? undefined
          : {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: props,
                    required: Object.keys(props),
                    additionalProperties: false,
                  },
                },
              },
            },
      responses: {
        '200': {
          description: 'Success. Amounts in stroops are decimal strings.',
          content: { 'application/json': { schema: { type: ['object', 'array'] } } },
        },
        ...Object.fromEntries(
          [400, 401, 403, 404, 409, 413, 422, 429, 503].map((s) => [
            s,
            {
              description: 'Request failed',
              content: {
                'application/json': { schema: { type: 'object', properties: { error: { type: 'string' } } } },
              },
            },
          ]),
        ),
      },
    }
    ;(paths['/' + path] ??= {})[method.toLowerCase()] = op
  }
  return {
    openapi: '3.1.0',
    info: { title: 'Stroopline Enterprise', version: '1.0.0' },
    servers: [{ url: base }],
    security: [{ bearer: [] }],
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
    paths,
  }
}

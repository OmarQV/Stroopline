import { recovery, whoCanAct, type Case, type Receipt } from '../../engine/src/index.ts'
import { say } from './lang.ts'
import { tidy } from './words.ts'

// Keep untrusted labels and memos on one line. The Markdown export uses an indented code block.
const line = (value: string) => value.replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')

export function supportTicket(subject: Case, hash: string, receipts: Receipt[], pending: number, registryId?: string) {
  // Amounts in a machine-readable ticket use a decimal point and no grouping.
  const decimal = (value: bigint) => tidy(value).replaceAll(',', '')
  const amounts = recovery(subject, receipts).map(row => ({
    asset: row.asset, reported: decimal(row.received), returned: decimal(row.returned), outstanding: decimal(row.outstanding),
  }))
  const targets = whoCanAct(subject).filter(a => a.step === 'locate-orders').map(a => ({
    destination: a.account, service: a.name, certainty: a.certainty, asset: a.asset,
    payments: a.payments.map(p => ({ at: p.at, from: p.from, paid: decimal(p.paid), attributed: decimal(p.stroops),
      memo: p.memo, operation: p.operation ?? null, transaction: p.tx })),
  }))
  const data = { format: 'stroopline-ticket/1', network: subject.network, ledger: subject.asOfLedger, caseHash: hash,
    registryId: registryId ?? null, amounts, targets, excludedPayments: pending,
    receipts: receipts.map(({ amount, ...r }) => ({ ...r, amount: decimal(amount) })) }
  const text = [
    'Stroopline · ' + subject.network + ' · ledger ' + subject.asOfLedger,
    'SHA-256 · ' + hash,
    ...(registryId ? ['Soroban · ' + registryId] : []),
    say('Internal review. Check the evidence and recipient before sharing.', 'Revisión interna. Comprueba la evidencia y el destinatario antes de compartir.'),
    ...amounts.map(a => a.asset + ' · ' + say(
      a.reported + ' reported / ' + a.returned + ' returned / ' + a.outstanding + ' outstanding',
      a.reported + ' reportados / ' + a.returned + ' devueltos / ' + a.outstanding + ' pendientes')),
    ...(pending ? [say('Unverified payments excluded', 'Pagos sin verificar excluidos') + ' · ' + pending] : []),
    ...data.receipts.map(r => say('Linked payment', 'Pago asociado') + ' · ' + r.amount + ' ' + r.asset + ' · ' + r.tx + ' · op ' + r.operation),
    '',
    targets.length ? say('Locate the deposits below and preserve the records. Confirm service ownership independently.',
      'Localiza los depósitos y conserva los registros. Confirma por separado quién opera el servicio.') :
      say('No deposit identified for lookup. Review the trace manually.', 'Sin depósitos identificados para búsqueda. Revisa el rastro manualmente.'),
    ...targets.flatMap(a => [
      '', [a.service, a.certainty, a.destination, a.asset].filter(Boolean).join(' · '),
      ...a.payments.flatMap(p => [
        p.at + ' · ' + p.from + ' → ' + a.destination,
        say('Full deposit', 'Depósito completo') + ' ' + p.paid + ' · ' + say('Attributed', 'Atribuido') + ' ' + p.attributed,
        'TX ' + (p.transaction ?? '—') + ' · op ' + (p.operation ?? '—') + ' · memo ' + (p.memo ?? '—'),
      ]),
    ]),
    '', say('Attach the report and original evidence separately. A payment alone does not prove intent.',
      'Adjunta por separado el informe y la evidencia original. Un pago por sí solo no acredita su motivo.'),
  ].map(line).join('\n')
  return { data, text, markdown: '## Stroopline\n\n' + text.split('\n').map(s => '    ' + s).join('\n') + '\n' }
}

// A draft URL can end up in browser history. Do not include the ticket body.
export function linearDraft(network: Case['network'], hash: string) {
  if (!/^[0-9a-f]{64}$/.test(hash) || !['mainnet', 'testnet'].includes(network)) throw new Error('Invalid ticket reference')
  const url = new URL('https://linear.new')
  url.searchParams.set('title', 'Stroopline · ' + network + ' · ' + hash.slice(0, 12))
  url.searchParams.set('description', say('Check the original case, reconcile returns and review outstanding deposits.',
    'Comprueba el expediente original, concilia las devoluciones y revisa los depósitos pendientes.'))
  return url.href
}

// CSV quoting alone does not stop spreadsheet formulas. Protect leading controls, spaces and operators.
export function csvField(value: string): string {
  const safe = /^[\t\r\n]|^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function movementCsv(subject: Case) {
  const rows = [['network', 'ledger_cutoff', 'utc', 'tx', 'operation:index', 'from', 'to', 'sent_asset', 'sent',
    'attributed_sent', 'received_asset', 'received', 'memo'],
  ...subject.movements.map(m => [subject.network, String(subject.asOfLedger), m.at, m.tx ?? '', m.order.join(':'),
    m.from, m.to ?? '', m.sent.asset, tidy(m.sent.stroops).replaceAll(',', ''), tidy(m.reported).replaceAll(',', ''),
    m.received.asset, tidy(m.received.stroops).replaceAll(',', ''), m.memo ?? ''])]
  return '\uFEFF' + rows.map(r => r.map(csvField).join(',')).join('\r\n') + '\r\n'
}

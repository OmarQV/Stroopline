import { recovery, type AssetBalance, type Case, type HeldBalance, type Receipt } from '../../engine/src/index.ts'
import { say } from './lang.ts'
import { tidy } from './words.ts'

// A deposit is accounted for at the boundary, even if its next owner is unknown.
export function coverage(b: AssetBalance) {
  const input = b.received + b.convertedIn
  const accounted = b.held + b.delivered + b.convertedOut + b.fees
  const valid = input > 0n && input === accounted + b.unexplained && b.unexplained >= 0n && accounted >= 0n
  return { input, accounted, percent: valid ? Number(accounted * 10000n / input) / 100 : null }
}

export function exposure(holdings: HeldBalance[], selected: HeldBalance, scope: 'asset' | 'account' | 'observe') {
  if (scope === 'observe') return []
  return holdings.filter(h => h.account === selected.account && (scope === 'account' || selected.asset === h.asset)
      && (h.held > 0n || (h.actual ?? h.computed) > 0n))
    .sort((a, b) => Number(b.asset === selected.asset) - Number(a.asset === selected.asset))
    .map(h => {
      const total = h.actual ?? h.computed
      return { asset: h.asset, traced: h.held, outside: total >= h.held ? total - h.held : null,
        estimated: h.actual === null, restricted: h.frozenByVote || h.authorized === false }
    })
}

// Build a new document from numbers and fixed labels only. Free text from imported files
// can contain identifiers anywhere, including in service names, memos and account labels.
export function maskedSummary(subject: Case, receipts: Receipt[], excluded: number) {
  const rows = recovery(subject, receipts)
  return [
    say('Stroopline · Redacted summary · Unsigned', 'Stroopline · Resumen ocultando identificadores · Sin firma'),
    subject.network === 'mainnet' ? 'Mainnet' : 'Testnet',
    say('Amounts may still identify an incident. Review before sharing.', 'Los importes pueden identificar el incidente. Revisa antes de compartir.'),
    say('Amounts per asset at the snapshot. Linked payments are counted separately.',
      'Importes por activo al corte. Los pagos asociados se cuentan por separado.'),
    ...subject.balances.flatMap((b, i) => {
      const row = rows.find(r => r.asset === b.asset)
      return ['', say('Asset ', 'Activo ') + (i + 1),
        say('Reported', 'Reportado') + ' · ' + tidy(b.received),
        say('Converted in / out', 'Conversiones de entrada / salida') + ' · ' + tidy(b.convertedIn) + ' / ' + tidy(b.convertedOut),
        say('Held / delivered / fees', 'Saldo / entregas / comisiones') + ' · ' + [b.held, b.delivered, b.fees].map(tidy).join(' / '),
        say('Unexplained', 'Sin explicar') + ' · ' + tidy(b.unexplained),
        ...(row ? [say('Returned / outstanding', 'Devuelto / pendiente') + ' · ' + tidy(row.returned) + ' / ' + tidy(row.outstanding)] : [])]
    }),
    '', say('Unverified payments excluded', 'Pagos sin verificar excluidos') + ' · ' + excluded,
    say('Verify the signed original and the purpose of each payment separately.',
      'Verifica por separado el original firmado y el motivo de cada pago.'),
  ].join('\n')
}

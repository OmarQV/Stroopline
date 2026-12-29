import { balanceLine, balanceToday, compareFreezeSources, HorizonSource, isFrozenByVote, readFrozenList, type Case } from '../../engine/src/index.ts'
import { short } from '../../engine/src/report.ts'
import { action, el } from './dom.ts'
import { say } from './lang.ts'
import { code, tidy, when } from './words.ts'

function flags(asset: string, authorized: boolean | null, voted: boolean | null) {
  const issuer = asset === 'XLM' ? '' : authorized === null ? say('Issuer unknown', 'Emisor sin datos') :
    authorized ? say('Authorized', 'Autorizado') : say('Issuer restriction', 'Restricción del emisor')
  const vote = voted === null ? 'CAP-77 ?' : voted ? say('CAP-77 restriction', 'Restricción CAP-77') : say('No CAP-77 entry', 'Sin entrada CAP-77')
  return [issuer, vote].filter(Boolean).join(' · ')
}

/** Keep a live observation out of the immutable evidence and its exports. */
export function compareToday(subject: Case) {
  const output = el('div', { className: 'live-check', role: 'status' })
  const button = action(say('Compare with today', 'Comparar con hoy'), async () => {
    output.replaceChildren(el('p', {}, say('Checking Horizon and RPC…', 'Consultando Horizon y RPC…')))
    const [source, result] = await Promise.all([HorizonSource.open(subject.network).catch(() => null), compareFreezeSources(subject.network)])
    const rpc = result.observed.find(r => r.xdr !== null && r.ledger! >= subject.asOfLedger)
    const entries = rpc?.xdr && result.status !== 'different' ? new Set(readFrozenList(rpc.xdr)) : null
    const lines: HTMLElement[] = []
    const held = subject.holdings.filter(h => h.held > 0n)
    for (const account of new Set(held.map(h => h.account))) {
      const record = source && source.asOfLedger >= subject.asOfLedger ? await source.account(account).catch(() => null) : null
      for (const h of held.filter(row => row.account === account)) {
        const line = balanceLine(record, h.asset)
        const now = line ? balanceToday(record, h.asset) : null
        lines.push(el('div', { className: 'comparison' },
          el('code', { title: account + ' · ' + h.asset }, short(account) + ' · ' + code(h.asset)),
          el('span', {}, say('Case', 'Caso'), ' · ', h.actual === null ? '—' : tidy(h.actual), ' · ', flags(h.asset, h.authorized, h.frozenByVote)),
          el('span', {}, say('Now', 'Ahora'), ' · ', !now ? say('Account or balance unavailable', 'Cuenta o saldo sin datos') :
            tidy(now.stroops) + ' · ' + flags(h.asset, now.authorized, entries ? isFrozenByVote(entries, account, h.asset) : null))))
      }
    }
    output.replaceChildren(el('p', { className: 'small' }, when(new Date().toISOString()), ' UTC · Horizon ',
      source ? String(source.asOfLedger) : say('unavailable', 'sin respuesta'),
      ' · RPC ', entries ? String(rpc!.ledger) : say('unavailable or conflicting', 'sin datos o discrepancia')),
      el('p', {}, say('Total balances of tracked holdings. Changes alone do not prove repayment.',
        'Saldos totales de las cuentas con fondos rastreados al corte. Un cambio de saldo no demuestra una devolución.')), ...lines)
  }, 'quiet')
  return el('div', {}, button, output)
}

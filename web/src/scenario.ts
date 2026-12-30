import { whoCanAct, type Case } from '../../engine/src/index.ts'
import { short } from '../../engine/src/report.ts'
import { el } from './dom.ts'
import { say } from './lang.ts'
import { code, tidy } from './words.ts'
import { coverage, exposure } from './review.ts'

export function reconciliation(subject: Case) {
  return subject.balances.map(b => {
    const { input, accounted, percent } = coverage(b)
    return el('section', { className: 'reconciled' },
      el('small', { className: 'hash' }, b.asset),
      el('p', {}, el('b', {}, percent === null ? say('Check totals', 'Revisar totales') :
        percent + say('% accounted for', '% explicado')), ' · ', tidy(accounted), ' / ', tidy(input), ' ', code(b.asset)),
      percent !== null && el('meter', { min: 0, max: 100, value: percent, ariaLabel: say('Accounted for', 'Explicado') }),
      el('p', {}, say('Held', 'En cuentas'), ' ', tidy(b.held), ' · ', say('Delivered', 'Entregado'), ' ', tidy(b.delivered),
        ' · ', say('Converted out', 'Convertido a otro activo'), ' ', tidy(b.convertedOut), ' · ', say('Fees', 'Comisiones'), ' ', tidy(b.fees)),
      el('p', { className: b.unexplained || percent === null ? 'problem' : 'small' }, say('Unexplained', 'Sin explicar'), ' · ', tidy(b.unexplained)))
  })
}

export function scenario(subject: Case) {
  const holdings = subject.holdings.filter(h => h.held > 0n)
  const orders = whoCanAct(subject).filter(a => a.step === 'locate-orders')
  const panel = el('details', { className: 'scenario' },
    el('summary', {}, say('Simulate a restriction', 'Simular una restricción')),
    el('p', { className: 'small' }, say('At the case ledger. No request is sent. A restriction does not return funds.',
      'Al corte del caso. Esta simulación no envía solicitudes. Restringir fondos no los devuelve.')))
  if (orders.length) panel.append(el('p', {}, say('For deposits, ask the recipient to locate the payment. Destinations: ',
    'Para depósitos, pide al receptor que localice el pago. Destinos: '), [...new Set(orders.map(a => a.name || short(a.account)))].join(', ')))
  if (!holdings.length) {
    panel.append(el('p', {}, say('No traced balance remains in the reviewed accounts.', 'No quedan saldos atribuidos en las cuentas revisadas.')))
    return panel
  }
  const target = el('select', { ariaLabel: say('Balance', 'Saldo') },
    ...holdings.map(h => el('option', {}, short(h.account) + ' · ' + tidy(h.held) + ' ' + code(h.asset))))
  const result = el('div', { role: 'status' })
  const controls = el('div', { className: 'scenario-options' })
  const buttons = (['observe', 'asset', 'account'] as const).map((scope, i) => {
    const button = el('button', { type: 'button', className: 'quiet' },
      [say('Monitor', 'Vigilar'), say('Issuer', 'Emisor'), say('Validator vote', 'Voto de validadores')][i]!)
    button.onclick = () => {
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)))
      const h = holdings[target.selectedIndex]!
      const canFreeze = subject.powers.some(p => p.account === h.account && p.asset === h.asset && p.canFreeze)
      const rows = exposure(subject.holdings, h, scope)
      result.replaceChildren(el('small', { className: 'hash' }, h.account),
        el('p', {}, scope === 'observe' ? say('No added restriction. Use Watch to check for changes.', 'Sin restricción nueva. Usa Vigilar para detectar cambios.') :
          scope === 'account' ? say('A vote can affect other assets and operations beyond this trace. Review account age and activity in Vote.',
            'El voto puede afectar otros activos y operaciones fuera del rastro. Revisa antigüedad y actividad en Voto.') :
            canFreeze ? say('The issuer could restrict this asset balance, including unrelated funds.', 'El emisor podría restringir el saldo de este activo, incluidos fondos ajenos.') :
              say('No issuer freeze authority identified for this balance.', 'No se identificó un emisor con facultad de congelar este saldo.')),
        ...(scope === 'asset' && !canFreeze ? [] : rows.map(row => el('section', {},
          el('small', { className: 'hash' }, row.asset),
          el('p', {}, tidy(row.traced), say(' attributed', ' atribuidos'), ' · ',
            el('b', {}, row.outside === null ? say('Review inconsistent balance', 'Revisar saldo inconsistente') :
              tidy(row.outside) + say(' outside the report', ' fuera del reporte')),
            row.estimated && say(' (estimate)', ' (estimación)'),
            row.restricted && say(' · already restricted', ' · ya restringido'))))))
    }
    return button
  })
  const reset = () => buttons[2]!.click()
  target.onchange = reset
  controls.append(...buttons)
  panel.append(target, controls, result)
  reset()
  return panel
}

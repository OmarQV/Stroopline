import pdf from 'pdfmake/build/pdfmake'
import fonts from 'virtual:report-fonts'
import type { Content, ContentText, TDocumentDefinitions } from 'pdfmake/interfaces'
import { say } from './lang.ts'

// Use the same snapshot as HTML. Only application-created links and text
// are copied. Never load remote fonts, images, styles or markup from a case.
const violet = '#5630a5', ink = '#211937', muted = '#534966'
function lines(node: Element, rows: Content[], inTimeline = false) {
  const tag = node.tagName
  if (tag === 'METER') return
  if (/^(MAIN|DIV|SECTION)$/.test(tag)) {
    if (node.classList.contains('recovery')) {
      const stack: Content[] = []
      for (const child of node.children) lines(child, stack)
      rows.push({ table: { widths: ['*'], body: [[{ stack, fillColor: '#f2eeff', margin: [9, 5, 9, 6] }]], dontBreakRows: true },
        layout: 'noBorders', margin: [0, 5, 0, 5] })
    } else for (const child of node.children) lines(child, rows, node.classList.contains('chronology'))
    return
  }
  if (tag === 'P' && node.parentElement?.classList.contains('timeline-track')) {
    const [offset, event, date] = Array.from(node.children, item => item.textContent?.trim() ?? '')
    rows.push({ columns: [
      { text: offset!, width: 74, bold: true, color: violet },
      { text: event!, width: '*' },
      { text: date!, width: 128, alignment: 'right', fontSize: 8.5, color: muted },
    ], columnGap: 7, margin: [0, 3, 0, 3], unbreakable: true })
    return
  }
  const piece = (item: Node): ContentText => ({
    text: (item.textContent ?? '').replaceAll('→', '->'),
    ...(item instanceof HTMLAnchorElement ? { link: item.href, color: violet, decoration: 'underline' as const } : {}),
    ...(item instanceof HTMLElement && ['B', 'STRONG'].includes(item.tagName) ? { bold: true, color: violet } : {}),
  })
  const small = tag === 'CODE' || tag === 'SMALL' || node.classList.contains('hash')
  const heading = tag === 'H2' || tag === 'H3'
  const warning = node.classList.contains('problem') || node.closest('.problem')
  rows.push({
    text: node instanceof HTMLAnchorElement ? [piece(node)] : [...node.childNodes].map(piece),
    fontSize: tag === 'H2' ? 23 : heading ? 13 : small ? 8.5 : 10,
    ...(heading ? { headlineLevel: 1 } : {}),
    bold: heading || tag === 'B', color: warning ? '#9f291c' : tag === 'H3' ? violet : small ? muted : ink,
    margin: [inTimeline && !heading ? 9 : 0, heading ? 9 : 2, 0, heading ? 5 : 3],
    ...(tag === 'P' && node.querySelector('a') && (node.textContent?.length ?? 0) < 500 ? { unbreakable: true } : {}),
  })
}

export function savePdf(snapshot: HTMLElement, hash: string, network: string) {
  const content: Content[] = []
  lines(snapshot, content)
  const definition: TDocumentDefinitions = {
    info: { title: 'Stroopline · ' + hash.slice(0, 12) },
    pageSize: 'A4', pageMargins: [42, 61, 42, 55],
    defaultStyle: { font: 'Roboto', lineHeight: 1.2, fontSize: 10, color: ink },
    header: { stack: [{ columns: [
      { text: 'Stroopline', bold: true, color: violet, fontSize: 15 },
      { text: network.toUpperCase() + '   /   ' + hash.slice(0, 12), alignment: 'right', color: muted, margin: [0, 5, 0, 0] },
    ] }, { canvas: [{ type: 'line', x1: 0, y1: 6, x2: 511, y2: 6, lineWidth: 0.7, lineColor: '#cdc4df' }] }],
      margin: [42, 20, 42, 0] },
    footer: (page, total) => ({
      columns: [
        { text: say('Verify the original JSON and linked payments.', 'Verifica el JSON original y los pagos asociados.') },
        { text: page + ' / ' + total, width: 'auto', alignment: 'right' },
      ], margin: [42, 14, 42, 0], fontSize: 8, color: muted,
    }),
    pageBreakBefore: (current, following) => current.headlineLevel === 1 && following.length === 0,
    content,
  }
  return new Promise<void>(resolve => {
    pdf.createPdf(definition, undefined, undefined, fonts)
      .download('stroopline-' + hash.slice(0, 8) + '.pdf', resolve)
  })
}

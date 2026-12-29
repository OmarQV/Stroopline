export const es = (localStorage.getItem('language') ?? navigator.language).startsWith('es')
export const t = (en: string, sp: string) => (es ? sp : en)
export const get = <T extends HTMLElement = HTMLElement>(query: string) => document.querySelector<T>(query)!
export const main = get('main'),
  nav = get('nav'),
  aside = get('aside')
document.documentElement.lang = t('en', 'es')
if (es) document.querySelectorAll<HTMLElement>('[data-es]').forEach((el) => (el.textContent = el.dataset.es!))
get('#language').textContent = t('ES', 'EN')
get('#language').onclick = () => {
  localStorage.setItem('language', t('es', 'en'))
  location.reload()
}
const root = document.documentElement
root.dataset.theme = localStorage.getItem('theme') || 'dark'
get('#theme').onclick = () => {
  localStorage.setItem('theme', (root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light'))
}
export function node(tag: string, text = '', cls = '') {
  const e = document.createElement(tag)
  e.textContent = text
  if (cls) e.className = cls
  return e
}
export function code(parent: HTMLElement, content: string) {
  const box = node('div', '', 'sample'),
    copy = node('button', t('Copy', 'Copiar'))
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(content)
      copy.textContent = '✓'
    } catch {
      copy.textContent = t('Select text', 'Selecciona el texto')
    }
  }
  box.append(copy, node('pre', content))
  parent.append(box)
}
export function link(href: string, title: string, cls = '') {
  const a = document.createElement('a')
  a.href = href
  a.textContent = title
  a.className = cls
  return a
}
export function active(href: string) {
  for (const a of nav.querySelectorAll('a'))
    if (a.hash === href) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  nav.querySelector('a[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  window.scrollTo(0, 0)
}

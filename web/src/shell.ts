/** The top of every page: the search, the language, light or dark, and the wallet. */
import { Moon, Sun } from 'lucide'
import './motion.css'
import { hashesIn } from '../../engine/src/index.ts'
import { connect, connected, disconnect, network, reconnect } from './connect.ts'
import { action, el, find, messageOf, phrase, svg } from './dom.ts'
import { say, speak, spoken, type Lang } from './lang.ts'

const switches = document.querySelectorAll<HTMLButtonElement>('[data-lang]')

/** Changes every text of the page that carries its Spanish, and tells the page to redo the rest. */
function read(lang: Lang): void {
  speak(lang)
  document.documentElement.lang = lang
  for (const node of document.querySelectorAll<HTMLElement>('[data-es]')) {
    node.dataset.en ??= node.textContent
    node.textContent = say(node.dataset.en, node.dataset.es!)
  }
  for (const name of ['title', 'placeholder', 'aria-label']) {
    for (const node of document.querySelectorAll(`[data-es-${name}]`)) {
      if (!node.hasAttribute(`data-en-${name}`)) node.setAttribute(`data-en-${name}`, node.getAttribute(name)!)
      node.setAttribute(name, say(node.getAttribute(`data-en-${name}`)!, node.getAttribute(`data-es-${name}`)!))
    }
  }
  for (const button of switches) button.ariaPressed = String(button.dataset.lang === lang)
  dispatchEvent(new Event('language'))
}
for (const button of switches) {
  button.onclick = () => {
    localStorage.setItem('language', button.dataset.lang!)
    read(button.dataset.lang as Lang)
  }
}
read((localStorage.getItem('language') ?? (navigator.language.startsWith('es') ? 'es' : 'en')) as Lang)

const theme = find('#theme'), page = document.documentElement
const favicon = find<HTMLLinkElement>('link[rel="icon"]')
function drawTheme(): void {
  const light = page.dataset.theme === 'light'
  favicon.href = light ? './stroopline-light.png' : './stroopline-dark.png'
  theme.replaceChildren(svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    ...(light ? Moon : Sun).map(([tag, attributes]) => svg(tag as 'path', attributes as Record<string, string>))))
}
theme.onclick = () => {
  localStorage.setItem('theme', page.dataset.theme = page.dataset.theme === 'light' ? 'dark' : 'light')
  drawTheme()
  dispatchEvent(new Event('theme'))
}
drawTheme()

/** Turns the transactions that were pasted into the address of their case. */
export function onSearch(go: (address: string) => void): void {
  const form = find<HTMLFormElement>('#start')
  form.onsubmit = (event) => {
    event.preventDefault()
    const asked = new FormData(form)
    go(`${asked.get('network')}=${hashesIn(String(asked.get('transactions'))).join(',')}`)
  }
}

const wallet = find<HTMLButtonElement>('#wallet'), box = find('#wallet-box')
function showWallet(): void {
  const address = connected()
  wallet.replaceChildren(...(address ? [`${address.slice(0, 4)}…${address.slice(-4)}`] : [phrase('Connect', 'Conectar', 'wide'), ' ', phrase('wallet', 'cartera')]))
  wallet.classList.toggle('on', address !== '')
  if (!address) box.hidePopover()
}
addEventListener('wallet', showWallet)

wallet.onclick = async () => {
  if (box.matches(':popover-open')) return box.hidePopover()
  wallet.disabled = true
  try {
    const address = await connect()
    const isTestnet = await network() === 'Test SDF Network ; September 2015'
    box.replaceChildren(
      el('h2', {}, phrase('Your wallet', 'Tu cartera')),
      el('p', { className: 'hash' }, address),
      el('p', {}, isTestnet
        ? phrase('It is on Test Net: you can be the victim of the live theft and sign cases.', 'Está en Test Net: puedes ser la víctima del robo en vivo y firmar casos.')
        : phrase('You can sign cases. For the live theft, switch it to Test Net.', 'Puedes firmar casos. Para el robo en vivo, cámbiala a Test Net.')),
      el('p', { className: 'small' }, phrase('This page only sees your address. Your key stays in the wallet.', 'Esta página solo ve tu dirección. Tu clave se queda en la cartera.')),
      action(phrase('Disconnect', 'Desconectar'), disconnect, 'quiet'),
    )
  } catch (error) {
    box.replaceChildren(
      el('h2', {}, phrase('Could not connect', 'No se pudo conectar')),
      el('p', {}, messageOf(error)),
      el('p', {}, el('a', { href: 'https://varialwallet.com/', target: '_blank', rel: 'noreferrer' }, phrase('Get Varial', 'Obtener Varial'))),
      el('p', { className: 'small' }, phrase('You do not need a wallet to press “Try it live”.', 'No necesitas cartera para pulsar «Pruébalo en vivo».')),
    )
  }
  wallet.disabled = false
  box.showPopover()
}
void reconnect().catch(() => undefined)

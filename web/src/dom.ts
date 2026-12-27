import { problemInSpanish } from './words.ts'
import { say } from './lang.ts'

type Child = Node | string | false | null

/** Creates an element. Text always goes in as text, never as HTML: case files come from strangers. */
export function el<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, props: Partial<HTMLElementTagNameMap[Tag]> = {}, ...children: Child[]): HTMLElementTagNameMap[Tag] {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children.filter((child) => child !== false && child !== null))
  return element
}

/** The same for a drawing. */
export function svg<Tag extends keyof SVGElementTagNameMap>(tag: Tag, attributes: Record<string, string | number> = {}, ...children: (Node | string | false)[]): SVGElementTagNameMap[Tag] {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value))
  element.append(...children.filter((child) => child !== false))
  return element
}

export const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!

export const external = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noreferrer' }, text)

/** What is shown while something is on its way. */
export const loading = (text: string): HTMLElement =>
  el('div', { className: 'waiting', role: 'status' }, el('div', { className: 'loader', ariaHidden: 'true' }, ...Array.from({ length: 7 }, () => el('i'))), text)

/** Text that follows the language of the page from then on. */
export function phrase(en: string, es: string, className = ''): HTMLSpanElement {
  const span = el('span', { className }, say(en, es))
  Object.assign(span.dataset, { en, es })
  return span
}

/** An error already written for the person, in their language. */
export class Said extends Error {}

export function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return error instanceof Said ? text : say(text, problemInSpanish(text))
}

/** A button that shows what went wrong next to itself and can be pressed again. */
export function action(text: string | Node, run: () => Promise<unknown>, className = ''): HTMLElement {
  const problem = el('p', { className: 'problem', role: 'alert' })
  const button = el('button', {
    type: 'button', className,
    async onclick() {
      button.disabled = true
      problem.textContent = ''
      await run().catch((error) => (problem.textContent = messageOf(error)))
      button.disabled = false
    },
  }, text)
  return el('div', { className: 'action' }, button, problem)
}

export function download(name: string, contents: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  el('a', { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

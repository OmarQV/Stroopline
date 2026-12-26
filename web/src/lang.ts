/** English and Spanish, side by side where each text is used. No page here, so the tests run in Node. */
export type Lang = 'en' | 'es'

let lang: Lang = 'en'
export const speak = (chosen: Lang): void => void (lang = chosen)
export const spoken = (): Lang => lang
export const say = (en: string, es: string): string => (lang === 'es' ? es : en)

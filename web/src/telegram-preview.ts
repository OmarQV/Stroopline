import { BatteryFull, CheckCheck, ChevronLeft, EllipsisVertical, LayoutGrid, Mic, Paperclip, Signal, Smile, Wifi } from 'lucide'
import { messages, languages, type Language } from '../../supabase/functions/stroopline-bot/language.ts'
import './telegram-preview.css'

function icon(shape: typeof Signal) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  for (const [tag, attrs] of shape) {
    const node = document.createElementNS(svg.namespaceURI,tag)
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value))
    svg.append(node)
  }
  return svg
}

function box(name:string, ...children:(Node|string)[]) {
  const node = document.createElement('div')
  node.className = 'tg-' + name
  node.append(...children)
  return node
}

// A self-contained, local conversation. No inputs, addresses or actions leave the preview.
export function phone(language:Language) {
  const feed = box('feed')
  const keys = box('keys')
  const input = box('input')
  const screen = box('screen',
    box('bar','17:38',box('island'),box('signals',icon(Signal),icon(Wifi),icon(BatteryFull))),
    box('header',icon(ChevronLeft),box('avatar'),box('name','Stroopline',box('status','bot')),icon(EllipsisVertical)),
    feed, box('compose',icon(Paperclip),input,icon(Mic)),keys,box('home'))
  const frame = box('device',screen)
  frame.classList.add('scene-phone')
  let paused = false, watching = true
  function bubble(text:string, mine=false, stamp='17:38', link='') {
    const time = document.createElement('time')
    time.textContent = stamp
    if (mine) time.append(icon(CheckCheck))
    const chat = box('bubble' + (mine ? ' tg-mine' : '') + ' cue',text)
    if (link) {
      const receipt = document.createElement('a')
      receipt.className = 'tg-link'
      receipt.href = 'https://stellar.expert/explorer/testnet/tx/a73ccc4494684f35a85c195e1a827da318613ebbb52b194b27ec3abf1bcfccd9'
      receipt.target = '_blank'
      receipt.rel = 'noopener noreferrer'
      receipt.textContent = link
      chat.append(receipt)
    }
    chat.append(time)
    feed.append(chat)
  }
  function render(action=0, focus=false) {
    const t = messages[language], es = language === 'es'
    const labels = t.keys.flat()
    const account = 'GDY7PW…7QUWL'
    const date = box('date',es ? 'Hoy' : 'Today')
    feed.replaceChildren(date)
    input.replaceChildren(icon(Smile), es ? 'Mensaje' : 'Message',icon(LayoutGrid))
    const buttons = (items:string[], handler:(index:number)=>void) => {
      keys.replaceChildren(...items.map((value,i) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = value
        button.onclick = () => handler(i)
        return button
      }))
      if (focus) keys.querySelectorAll('button')[action]?.focus({preventScroll:true})
    }
    if (action === 6) {
      bubble(labels[6]!,true)
      bubble('Elige tu idioma · Choose your language')
      buttons(languages,i => {language = i === 0 ? 'es' : 'en'; render(1,true)})
      keys.querySelector('button')?.focus({preventScroll:true})
      return
    }
    bubble(labels[action]!,true,'17:37')
    if (action === 0) {
      watching = true
      paused = false
      bubble(es ? 'Pega tu dirección pública de Testnet. Nunca envíes tu clave secreta.' :
        'Paste your public Testnet address. Never send your secret key.',false,'17:37')
      bubble(account,true,'17:37')
      bubble(t.added,false,'17:37')
      bubble(t.received + ' · 0.01 XLM\nStellar Testnet · ' + account,false,'17:38',t.view + ' ↗')
    } else if (action === 4) bubble(t.test)
    else if (!watching) bubble(t.empty + '\n' + t.guide)
    else if (action === 1) bubble('📊 Stellar Testnet · 1/5\n' + (paused ? t.paused : t.active) + ' · ' + account)
    else if (action === 5) {watching = false; bubble(t.removed + ' · ' + account)}
    else {paused = action === 2; bubble(account + '\n' + (paused ? t.pause : t.resume))}
    buttons(labels,i => render(i,true))
  }
  render()
  return frame
}

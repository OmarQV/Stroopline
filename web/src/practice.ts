import { download, el } from './dom.ts'
import { say } from './lang.ts'

type Result = 'independent' | 'assisted' | 'unfinished'
type Trial = { task: string; seconds: number; outcome: Result; hints: number }
const tasks = [
  ['balance', 'Find the outstanding amount and who to contact', 'Identificar el pendiente y a quién contactar'],
  ['deposit', 'Locate the deposit, operation and memo', 'Localizar el depósito, operación y memo'],
  ['ticket', 'Prepare the support ticket', 'Preparar el ticket de soporte'],
  ['evidence', 'Check the evidence', 'Comprobar la evidencia'],
] as const

/** Voluntary, local observation. Never write clipboard data, addresses or navigation events. */
export function practice() {
  const trials: Trial[] = []
  const task = el('select', { ariaLabel: say('Task', 'Tarea') },
    ...tasks.map(([value, en, es]) => el('option', { value }, say(en, es))))
  const output = el('output', {}, '0 s')
  const list = el('ol')
  const start = el('button', { type: 'button' }, say('Start timer', 'Iniciar cronómetro'))
  const stop = el('button', { type: 'button', disabled: true }, say('Completed', 'Completada'))
  const fail = el('button', { type: 'button', disabled: true, className: 'quiet' }, say('Unfinished', 'Sin completar'))
  const help = el('button', { type: 'button', disabled: true, className: 'quiet' })
  const save = el('button', { type: 'button', disabled: true, className: 'quiet' }, say('Export results', 'Exportar resultados'))
  const reset = el('button', { type: 'button', disabled: true, className: 'plain' }, say('Clear', 'Borrar'))
  let began = 0, hints = 0, timer: number | undefined
  const seconds = () => Math.round((performance.now() - began) / 100) / 10
  const count = () => { help.textContent = say('Hint', 'Pista') + ' +1 · ' + hints }
  count()
  const toggle = (running: boolean) => {
    task.disabled = start.disabled = running
    stop.disabled = fail.disabled = help.disabled = !running
    reset.disabled = save.disabled = running || trials.length === 0
  }
  start.onclick = () => {
    hints = 0
    count()
    began = performance.now()
    output.textContent = '0 s'
    toggle(true)
    timer = window.setInterval(() => {
      if (!output.isConnected) return clearInterval(timer)
      output.textContent = Math.floor(seconds()) + ' s'
    }, 500)
  }
  help.onclick = () => { ++hints; count() }
  const finish = (outcome: Result) => {
    clearInterval(timer)
    const trial = { task: task.value, seconds: seconds(), outcome, hints }
    trials.push(trial)
    output.textContent = trial.seconds + ' s'
    list.append(el('li', {}, task.selectedOptions[0]!.text + ' · ' + output.textContent + ' · ' +
      (outcome === 'unfinished' ? say('Unfinished', 'Sin completar') : hints ? say('Hints', 'Pistas') + ' ' + hints : say('Unaided', 'Sin ayuda'))))
    toggle(false)
  }
  stop.onclick = () => finish(hints ? 'assisted' : 'independent')
  fail.onclick = () => finish('unfinished')
  save.onclick = () => download('stroopline-session.json', JSON.stringify({ format: 'stroopline-session/1', trials }, null, 2))
  reset.onclick = () => { trials.length = hints = 0; count(); list.replaceChildren(); output.textContent = '0 s'; toggle(false) }
  return el('details', { className: 'practice' },
    el('summary', {}, say('Optional usability timer', 'Cronómetro de evaluación opcional')),
    el('p', { className: 'small' }, say('With consent, time one task at a time. Record hints and mark the outcome yourself. Export before leaving this case or changing language. Only task, seconds, hints and outcome are included.',
      'Con permiso, mide una tarea por vez. Marca cada pista y el resultado. Exporta antes de salir del caso o cambiar de idioma. Solo se incluyen la tarea, segundos, pistas y resultado.')),
    el('div', { className: 'actions' }, task, output, start, help, stop, fail), list, el('div', { className: 'actions' }, save, reset))
}

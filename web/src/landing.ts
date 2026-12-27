import aquarius from '../../fixtures/aquarius.json?url'
import cases from '../../fixtures/cases.json'
import { buildCase, FixtureSource } from '../../engine/src/index.ts'
import { el, find, messageOf } from './dom.ts'
import { graphView } from './graph-view.ts'
import { onSearch } from './shell.ts'
import './story.ts'

onSearch((address) => location.assign(`./app.html#${address}`))

const map = find('#map')
try {
  const subject = await buildCase(new FixtureSource(await (await fetch(aquarius)).json()), cases.aquarius.input)
  const draw = () => map.replaceChildren(graphView(subject, () => {}).element)
  draw()
  addEventListener('language', draw)
} catch (error) {
  map.replaceChildren(el('p', { className: 'problem' }, messageOf(error)))
}

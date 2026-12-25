/** Runs a real case on its saved public data. */
import { readFileSync } from 'node:fs'
import { FixtureSource, trace, type Trace, type TraceInput } from '../src/index.ts'

const read = (file: string) => JSON.parse(readFileSync(new URL(`../../fixtures/${file}`, import.meta.url), 'utf8'))

export const realSource = (name: string) => new FixtureSource(read(`${name}.json`))
export const realInput = (name: string): TraceInput => read('cases.json')[name].input
export const runCase = (name: string): Promise<Trace> => trace(realSource(name), realInput(name))

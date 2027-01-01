import type { BufferGeometry, Group } from 'three'

export type Part = {
  id: string
  name: string
  layer: string
  what: string
  /** the name to ask for in a quiz (quiz.ts) */
  label?: string
  geo: BufferGeometry
  /** where it sits (built models); anatomy is already in place */
  at?: [number, number, number]
  turn?: [number, number, number]
  color?: number
  /** see-through: 0 to 1 */
  clear?: number
  /** which way it moves when exploded, and how far (default: away from the middle) */
  out?: [number, number, number]
  /** a label worth quizzing on (default yes) */
  quiz?: boolean
}
export type Layer = { id: string; name: string; color: number; off?: boolean; clear?: number }
export type Built = { parts: Part[]; /** moves the parts while it runs (t: seconds) */ run?: (t: number, part: (id: string) => Group | undefined) => void }
export type Choice = { label: string; values: { id: string; name: string }[] }
export type Model = {
  id: string
  title: string
  group: 'Body' | 'Cells and chemistry' | 'How things work' | 'Simulations'
  about: string
  layers: Layer[]
  /** words in a week's title or files that mean this model belongs there */
  words?: RegExp
  note?: string
  choice?: Choice
  build: (choice?: string) => Promise<Built>
  /** what the Run button says, for models that move */
  runs?: string
}
export type Sim = { id: string; title: string; about: string; version: string; words: RegExp }

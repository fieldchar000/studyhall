// What a Maker page is made of. Kept inside the page's own file, so the file alone is enough to open, edit or share it.

export type From = 'slides' | 'general' | 'unchecked'
export type Fact = {
  id: string
  text: string
  from: From
  /** where it's from: "Week 3 slides · Slide 12" */
  where?: string
  /** the words it was matched to (taken out when the page is shared) */
  quote?: string
}
export type PageQuestion = {
  /** "Question 4" when it's from their worksheet */
  ref?: string
  ask: string
  hint: string
  options: string[]
  answer: string
  /** how the page shows it */
  apply: string
  /** the fact it rests on */
  fact?: string
}
export type Spec = {
  v: 1
  title: string
  ask: string
  form: '3d' | 'simulation' | 'diagram' | 'steps'
  intro: string
  facts: Fact[]
  questions: PageQuestion[]
  explain?: { ask: string; points: string }
  /** what this model leaves out */
  simplified: string
  js: string
  /** Explorer model that shows the real thing */
  explorer?: string
  model: string
  made: number
  /** the version before the last change, for Undo */
  before?: Omit<Spec, 'before'>
}

// The checks on a Maker page that need no Claude: does a fact's wording, and every number in it, appear in the line it
// says it came from; and are there doses or clinical values that aren't from your own files. No app imports: testable.

const SMALL = new Set('the a an and or of to in on at by for from with is are was were be been it its this that these those as into than then so which who when where what how can may will also their your our his her they them you we not no has have had do does'.split(' '))
const stem = (w: string): string => w.replace(/(ies)$/, 'y').replace(/(ations?|ating|ated|ates|ings?|ed|es|s)$/, '')
const words = (s: string): string[] => (s.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []).filter((w) => !SMALL.has(w)).map(stem)
export const numbers = (s: string): string[] => (s.replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)))

const AGAINST: [RegExp, RegExp][] = [
  [/\b(increas|ris(e|es|ing)|rais|higher|more|faster|greater|up)\w*/i, /\b(decreas|fall|drop|reduc|lower|less|slower|down)\w*/i],
  [/\b(contract|systol|constrict)\w*/i, /\b(relax|diastol|dilat)\w*/i],
  [/\baway from\b/i, /\b(towards?|back to|into)\b/i],
  [/\b(left)\b/i, /\b(right)\b/i],
  [/\b(before)\b/i, /\b(after)\b/i],
  [/\b(sympathetic)\b/i, /\b(parasympathetic)\b/i],
  [/\b(hyper)\w+/i, /\b(hypo)\w+/i]
]
const NOT = /\b(not|no|never|without|cannot|can't|don't|doesn't|isn't|aren't|neither|nor)\b/i

/** 'strong': nearly all its words and all its numbers are in the source. 'no': a number that isn't there, or barely any
 *  words in common. 'weak': in between, or one says the opposite of the other. */
export function match(fact: string, source: string): 'strong' | 'weak' | 'no' {
  const have = new Set(numbers(source))
  if (numbers(fact).some((n) => !have.has(n))) return 'no'
  const src = new Set(words(source))
  const w = [...new Set(words(fact))]
  const share = w.length ? w.filter((x) => src.has(x)).length / w.length : 0
  if (share < 0.25) return 'no'
  const flips = NOT.test(fact) !== NOT.test(source) || AGAINST.some(([a, b]) => (a.test(fact) && !a.test(source) && b.test(source)) || (b.test(fact) && !b.test(source) && a.test(source)))
  return share >= 0.8 && !flips ? 'strong' : 'weak'
}

/** Doses, drip rates and clinical readings: only ever from your own files. */
export const CLINICAL = /\d[\d.,]*\s*(?:[-–to]+\s*\d[\d.,]*\s*)?(?:mg|mcg|µg|μg|micrograms?|milligrams?|units?|iu|mmol|meq|mmhg|bpm|(?:beats|breaths|drops)(?:\s*(?:per|\/)\s*min\w*)?|ml\s*\/\s*(?:kg|h|hr|hour|min)|l\s*\/\s*min|°\s*c|degrees celsius)(?![a-z])/i

/** Sentences written straight into the page's code, which no fact stands behind. */
export function loose(js: string, facts: string[]): string[] {
  const known = new Set(facts.map((f) => f.trim().toLowerCase()))
  const found = [...js.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => (m[1] ?? m[2] ?? m[3] ?? '').replace(/\\(['"`])/g, '$1').trim())
  return [...new Set(found)].filter((s) => !known.has(s.toLowerCase()) && !s.includes('${') && (s.split(/\s+/).length > 7 || CLINICAL.test(s)))
}

// "Name this part": a few parts lit up one by one. What you miss goes into Active recall, as a question in words.

import type { Module } from '@shared/types'
import { api } from '../data'
import { saveRecall } from '../recallSave'
import { plainName } from './what'
import type { Model, Part } from './types'

export type NameQ = { part: Part; options: string[] }
const mix = <T>(xs: T[]): T[] => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
export const shown = (p: Part): string => p.label ?? p.name
/** Names to ask for. Left and right are dropped only where they can't be told apart by what they do (the two kidneys), or
 *  when everything is from one side (the hand); never where the side matters (the two ventricles). */
export function label(parts: Part[]): void {
  const side = (p: Part): string | undefined => /\b(left|right)\b/i.exec(p.name)?.[1].toLowerCase()
  const oneSided = new Set(parts.map(side).filter(Boolean)).size < 2
  for (const p of parts) {
    const s = side(p)
    if (!s) continue
    const plain = plainName(p.name)
    const twins = parts.filter((x) => x !== p && plainName(x.name) === plain)
    if (oneSided || (twins.length && twins.every((t) => t.what === p.what))) p.label = plain[0].toUpperCase() + plain.slice(1)
  }
}

export function nameQuiz(parts: Part[], n = 8): NameQ[] {
  const ok = parts.filter((p) => p.quiz !== false)
  const seen = new Set<string>()
  const once = mix(ok).filter((p) => !seen.has(shown(p)) && seen.add(shown(p)))
  if (once.length < 4) return []
  return once.slice(0, n).map((part) => {
    // (wrong answers from the same layer first: those are the ones worth telling apart)
    const others = [...mix(once.filter((p) => p !== part && p.layer === part.layer)), ...mix(once.filter((p) => p.layer !== part.layer))].slice(0, 3)
    return { part, options: mix([part, ...others]).map(shown) }
  })
}

/** Missed parts that say what they do, as recall questions. Returns how many were saved. */
export async function saveMissed(model: Model, missed: NameQ[], all: Part[], modules: Module[]): Promise<number> {
  const weeks = await api.list('weeks')
  const words = model.words
  const week = words ? weeks.find((w) => words.test(w.title) && modules.some((m) => m.id === w.module_id)) : undefined
  const mod = week ? modules.find((m) => m.id === week.module_id) : model.group === 'Body' ? modules.find((m) => /\bbio|anatomy|physiology|\bhbs\b|human body/i.test(`${m.name} ${m.code}`)) : undefined
  const qs = missed.filter((q) => q.part.what.length > 12)
  if (!mod || !qs.length) return 0
  return saveRecall(
    mod.id,
    week?.number ?? 1,
    `3D: ${model.title}`,
    model.title,
    qs.map((q) => {
      const right = shown(q.part)
      // (never an option that would also be right: same job, different name)
      const wrong = mix(all.filter((p) => p.quiz !== false && shown(p) !== right && p.what !== q.part.what)).map(shown)
      const options = mix([right, ...[...new Set([...q.options.filter((o) => wrong.includes(o)), ...wrong])].slice(0, 3)])
      const what = q.part.what.replace(new RegExp(right.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'this part')
      return { prompt: `${model.title}. Which part is this? ${what}`, options, answer: right }
    })
  )
}

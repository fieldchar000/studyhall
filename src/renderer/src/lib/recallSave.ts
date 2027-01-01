// Questions you missed somewhere else (the 3D quiz, a Maker page) kept as recall questions, so they come back.

import { api, notifyChanged } from './data'

export type Missed = { prompt: string; options: string[]; answer: string }

/** One set per source ("3D: Heart"); a question already in it isn't added twice. Returns how many were new. */
export async function saveRecall(moduleId: string, week: number, file: string, topic: string, qs: Missed[]): Promise<number> {
  if (!qs.length) return 0
  const papers = await api.list('exam_papers', { module_id: moduleId })
  const old = papers.find((p) => p.notes.includes('"recall":1') && p.notes.includes(JSON.stringify(file)))
  const paper = old ?? (await api.create('exam_papers', { module_id: moduleId, title: `Recall · ${file}`, kind: 'practice', notes: JSON.stringify({ recall: 1, week, source: 'content', file }) }))
  const have = new Set((await api.list('quiz_questions', { paper_id: paper.id })).map((q) => q.prompt))
  let n = 0
  for (const q of qs) {
    if (have.has(q.prompt)) continue
    have.add(q.prompt)
    await api.create('quiz_questions', { paper_id: paper.id, module_id: moduleId, kind: 'mcq', prompt: q.prompt, options: JSON.stringify(q.options), answer: q.answer, topic, sort: have.size })
    n++
  }
  if (n) notifyChanged('quiz_questions')
  return n
}

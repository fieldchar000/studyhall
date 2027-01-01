// The pack the phone keeps outside the app (StudyPack.java): reminders you answer right in the notification, and what
// the home-screen widget shows. Made on the phone from its own copy of your data, so it needs no laptop, internet or
// Claude. Shared code with no phone or PC parts, so it can be tested anywhere.
import { list } from './db'
import { busyOn, phoneQuizSettings, planNudges, type PhoneNudge } from './phoneQuiz'
import { saveQuiz, type QuizAsk } from './recallQuiz'

export type PackQ = { id: string; q: string; o: string[]; /** which of `o` is right */ a: number }
export type Pack = {
  nudges: { at: number; title: string; qs: PackQ[]; ask: QuizAsk | null }[]
  widget: { classes: { start: number; end: number; name: string; room: string }[]; due: { at: number; name: string }[]; qs: PackQ[] }
}
type Row = { id: string; module_id: string | null; paper_id: string | null; kind: string; prompt: string; options: string | null; answer: string; due_at: string | null; times_seen: number; times_right: number }

const mix = <T>(xs: T[]): T[] => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
/** As three short choices (Android shows at most three buttons), or null when it's too long for a notification. */
function short(r: Row): PackQ | null {
  let all: string[] = []
  try {
    all = (JSON.parse(r.options ?? '[]') as string[]).map((o) => String(o).replace(/\s+/g, ' ').trim())
  } catch {
    return null
  }
  const right = r.answer.replace(/^\(Nova's answer\) /, '').replace(/\s+/g, ' ').trim()
  // ("all of the above" and the like only make sense with every option there)
  if (!all.includes(right) || all.length < 3 || all.some((o) => /\b(all|none|both|neither) (of )?(the )?(above|these|a and b)|\b[a-d] and [a-d]\b/i.test(o))) return null
  const o = mix([right, ...mix(all.filter((x) => x !== right)).slice(0, 2)])
  const q = r.prompt.replace(/\s+/g, ' ').trim()
  return q.length > 190 || o.some((x) => x.length > 64) ? null : { id: r.id, q, o, a: o.indexOf(right) }
}

/** The reminders that can be answered in place, and the ones that can't (they open the app, as before). */
export function phonePack(now = Date.now()): { pack: Pack; rest: PhoneNudge[] } {
  const mods = list<{ id: string; code: string; name: string }>('modules', { archived: 0 })
  const live = new Set(mods.map((m) => m.id))
  const papers = new Set(list<{ id: string; notes: string }>('exam_papers', { kind: 'practice' }).filter((p) => p.notes.includes('"recall":1')).map((p) => p.id))
  const rank = (r: Row): number => (r.due_at ? (Date.parse(r.due_at) <= now ? 2 : -1) : 1) + (r.times_seen > r.times_right ? 0.7 : 0) + Math.random()
  const rows = list<Row>('quiz_questions')
    .filter((r) => r.kind === 'mcq' && r.paper_id && papers.has(r.paper_id) && r.module_id && live.has(r.module_id) && !phoneQuizSettings().skip.includes(r.module_id))
    .map((r) => ({ r, k: rank(r), s: short(r) }))
    .filter((x): x is { r: Row; k: number; s: PackQ } => !!x.s)
    .sort((a, b) => b.k - a.k)
  const used = new Set<string>()
  const take = (moduleId: string | null, n: number, first?: string): PackQ[] => {
    const xs = rows.filter((x) => !used.has(x.s.id) && (!moduleId || x.r.module_id === moduleId)).sort((a, b) => Number(b.s.id === first) - Number(a.s.id === first))
    const got = xs.slice(0, n).map((x) => x.s)
    got.forEach((x) => used.add(x.id))
    return got
  }
  const nudges: Pack['nudges'] = []
  const rest: PhoneNudge[] = []
  for (const n of planNudges(now)) {
    const qs = n.kind === 'daily' || nudges.length >= 40 ? [] : take(n.ask?.modules?.[0] ?? null, 3, n.ask?.first)
    if (qs.length) nudges.push({ at: Date.parse(n.at), title: n.title, qs, ask: n.ask })
    else rest.push(n)
  }
  // The widget: a week of classes, what's due in the next fortnight, and a dozen questions.
  const classes: Pack['widget']['classes'] = []
  for (let d = 0; d < 7; d++) {
    const day = new Date(now)
    day.setHours(12, 0, 0, 0)
    day.setDate(day.getDate() + d)
    for (const b of busyOn(day, mods)) if (b.end > now) classes.push({ start: b.start, end: b.end, name: mods.find((m) => m.id === b.moduleId)?.name ?? b.title, room: b.room })
  }
  const soon = now + 14 * 864e5
  const inTime = (t: string | null): boolean => !!t && Date.parse(t) >= now && Date.parse(t) <= soon
  const due = [
    ...list<{ title: string; due_at: string | null; status?: string; completed_at?: string | null }>('tasks').filter((t) => inTime(t.due_at) && t.status !== 'done' && !t.completed_at),
    ...list<{ title: string; due_at: string | null; score_pct: number | null }>('assessments').filter((a) => inTime(a.due_at) && a.score_pct == null)
  ]
    .map((x) => ({ at: Date.parse(x.due_at!), name: x.title }))
    .sort((a, b) => a.at - b.at)
  return { pack: { nudges, widget: { classes: classes.sort((a, b) => a.start - b.start).slice(0, 30), due: due.slice(0, 12), qs: take(null, 12) } }, rest }
}

/** Answers given in notifications and on the widget, filed in Active recall. */
export function savePackAnswers(json: string): number {
  let xs: { id: string; right: boolean; at: number }[] = []
  try {
    xs = JSON.parse(json) as typeof xs
  } catch {
    return 0
  }
  if (!Array.isArray(xs) || !xs.length) return 0
  saveQuiz(
    xs.map((x) => ({ id: String(x.id), grade: x.right ? 'got' : 'missed' })),
    { size: 'micro', source: 'both', seconds: xs.length * 15 }
  )
  return xs.length
}

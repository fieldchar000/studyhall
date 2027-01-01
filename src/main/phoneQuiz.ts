// When the phone asks you a quick quiz. The phone works out the next few days of reminders itself (after each class, a
// 3-question quiz every few hours, and the day's full recall at 9:30 pm) and hands them to Android, so they come even
// with Armillary closed and the laptop shut. The questions are already on the phone (synced). Planned again whenever
// something changes: a quiz done pushes the next one back. Shared code: only the phone schedules (mobile/main.ts).
import { getDb, getSetting, list, setSetting } from './db'
import { recallDoneToday, recallOverview, SIZES, type QuizAsk } from './recallQuiz'

export type PhoneQuizSettings = {
  on: boolean
  /** hours between quick quizzes */
  every: number
  from: string
  to: string
  afterClass: boolean
  /** the full quiz at 9:30 pm, when the day's isn't done */
  daily: boolean
  /** modules never asked about on their own */
  skip: string[]
}
export type PhoneNudge = { at: string; kind: 'class' | 'quick' | 'daily'; title: string; body: string; ask: QuizAsk | null }

const DEFAULTS: PhoneQuizSettings = { on: true, every: 3, from: '09:00', to: '21:00', afterClass: true, daily: true, skip: [] }
export const phoneQuizSettings = (): PhoneQuizSettings => ({ ...DEFAULTS, ...(getSetting<Partial<PhoneQuizSettings>>('phone_quiz') ?? {}) })
export function setPhoneQuizSettings(patch: Partial<PhoneQuizSettings>): PhoneQuizSettings {
  const next = { ...phoneQuizSettings(), ...patch }
  next.every = Math.min(8, Math.max(1, Number(next.every) || 3))
  setSetting('phone_quiz', next)
  phoneQuizHooks.changed()
  return next
}
export const phoneQuizHooks = {
  /** plan again (the phone fills this in) */
  changed: (): void => {},
  /** a real reminder in a few seconds, to see it work */
  test: async (): Promise<string> => 'Reminders like this come on your phone.'
}

const MIN = 60_000
const DAYS = 5
const MOST = 48
const pad = (n: number): string => String(n).padStart(2, '0')
const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const at = (day: Date, hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(day)
  d.setHours(h || 0, m || 0, 0, 0)
  return d.getTime()
}

export type Busy = { start: number; end: number; moduleId: string | null; title: string; room: string }
/** That day's classes (the timetable, within its term dates) and events with a time (your calendar and its feeds). */
export function busyOn(day: Date, mods: { id: string; code: string; name: string }[]): Busy[] {
  const wd = ((day.getDay() + 6) % 7) + 1
  const key = ymd(day)
  const out: Busy[] = list<{ module_id: string; weekday: number; start_time: string; end_time: string; valid_from: string | null; valid_to: string | null; location?: string | null }>('timetable_slots')
    .filter((s) => s.weekday === wd && (!s.valid_from || s.valid_from.slice(0, 10) <= key) && (!s.valid_to || s.valid_to.slice(0, 10) >= key))
    .map((s) => ({ start: at(day, s.start_time), end: at(day, s.end_time), moduleId: s.module_id, title: 'Class', room: s.location ?? '' }))
  const from = new Date(at(day, '00:00')).toISOString()
  const to = new Date(at(day, '00:00') + 864e5).toISOString()
  type Ev = { title: string; start_at: string; end_at: string; module_id?: string | null }
  const db = getDb()
  let evs = db.prepare('SELECT title, start_at, end_at, module_id FROM events WHERE deleted_at IS NULL AND all_day = 0 AND start_at >= ? AND start_at < ?').all(from, to) as unknown as Ev[]
  try {
    evs = [...evs, ...(db.prepare('SELECT title, start_at, end_at FROM subscription_events WHERE all_day = 0 AND start_at >= ? AND start_at < ?').all(from, to) as unknown as Ev[])]
  } catch {
    /* no feeds */
  }
  for (const e of evs) {
    const start = Date.parse(e.start_at)
    const end = Date.parse(e.end_at)
    // (deadlines in the school's calendar feed aren't classes; nor is your own revision block)
    if (!(end - start >= 20 * MIN) || end - start > 10 * 60 * MIN || /\b(due|deadline|closes?|submission|quiz|revise)\b/i.test(e.title)) continue
    const t = ` ${e.title.toLowerCase()} `
    const m = mods.find((x) => x.id === e.module_id) ?? mods.find((x) => [x.name, x.code].some((w) => w.trim().length > 2 && t.includes(` ${w.toLowerCase().trim()} `)))
    // The same class in the timetable and the calendar counts once.
    if (out.some((b) => Math.abs(b.end - end) < 15 * MIN && (!m || b.moduleId === m.id))) continue
    out.push({ start, end, moduleId: m?.id ?? null, title: e.title, room: '' })
  }
  return out
}

/** A question to show in the reminder itself (due or never seen first), or null. */
function teaser(moduleId: string | null, used: Set<string>, pool: Pool): { id: string; moduleId: string; prompt: string } | null {
  const xs = pool.filter((q) => (!moduleId || q.moduleId === moduleId) && !used.has(q.id))
  const q = xs[0]
  if (!q) return null
  used.add(q.id)
  return q
}
type Pool = { id: string; moduleId: string; prompt: string }[]

/** Every reminder from now on, for the next few days, soonest first. */
export function planNudges(now = Date.now()): PhoneNudge[] {
  const s = phoneQuizSettings()
  if (!s.on) return []
  const ov = recallOverview()
  const mods = list<{ id: string; code: string; name: string }>('modules', { archived: 0 })
  const live = new Set(mods.map((m) => m.id))
  const ready = ov.modules.filter((m) => m.total >= 3 && live.has(m.id) && !s.skip.includes(m.id))
  if (!ready.length) return []
  const nameOf = (id: string): string => ov.modules.find((m) => m.id === id)?.name ?? 'your module'
  // What to show: due questions first, then new ones; mixed between modules.
  const papers = new Set(list<{ id: string; notes: string }>('exam_papers', { kind: 'practice' }).filter((p) => p.notes.includes('"recall":1')).map((p) => p.id))
  const pool: Pool = list<{ id: string; module_id: string | null; paper_id: string | null; kind: string; prompt: string; due_at: string | null; times_seen: number; times_right: number }>('quiz_questions')
    .filter((q) => q.kind === 'mcq' && q.paper_id && papers.has(q.paper_id) && ready.some((m) => m.id === q.module_id) && q.prompt.length <= 170)
    .map((q) => ({ q, rank: (q.due_at ? (Date.parse(q.due_at) <= now ? 2 : -1) : 1) + (q.times_seen > q.times_right ? 0.7 : 0) + Math.random() }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ q }) => ({ id: q.id, moduleId: q.module_id!, prompt: q.prompt.replace(/\s+/g, ' ').trim() }))
  const used = new Set<string>()
  const lastQuiz = Math.max(
    0,
    ...list<{ created_at: string; notes: string }>('paper_attempts', { kind: 'quiz' })
      .filter((a) => a.notes.includes('"recall":1'))
      .map((a) => Date.parse(a.created_at))
  )
  const out: PhoneNudge[] = []
  for (let d = 0; d < DAYS && out.length < MOST; d++) {
    const day = new Date(now)
    day.setHours(12, 0, 0, 0)
    day.setDate(day.getDate() + d)
    const busy = busyOn(day, mods)
    const inClass = (t: number): Busy | undefined => busy.find((b) => t >= b.start - 5 * MIN && t < b.end)
    const today: PhoneNudge[] = []
    if (s.afterClass) {
      const seen = new Set<string>()
      for (const b of [...busy].sort((x, y) => x.end - y.end)) {
        if (!b.moduleId || !ready.some((m) => m.id === b.moduleId)) continue
        let t = b.end + 5 * MIN
        // (straight into another class: after that one)
        for (let next = inClass(t), i = 0; next && i < 6; next = inClass(t), i++) t = next.end + 5 * MIN
        // (once per module a day, after its last class)
        const last = Math.max(...busy.filter((x) => x.moduleId === b.moduleId).map((x) => x.end))
        if (b.end < last || seen.has(b.moduleId) || t <= now || lastQuiz > b.end) continue
        seen.add(b.moduleId)
        // Two classes ending together: a few minutes apart.
        while (today.some((n) => Math.abs(Date.parse(n.at) - t) < 10 * MIN)) t += 10 * MIN
        const q = teaser(b.moduleId, used, pool)
        today.push({
          at: new Date(t).toISOString(),
          kind: 'class',
          title: `${nameOf(b.moduleId)} is done. Lock it in?`,
          body: q ? `${q.prompt} (3 questions, a minute)` : '3 questions while it’s fresh. About a minute.',
          ask: { size: 'micro', modules: [b.moduleId], latest: true, first: q?.id }
        })
      }
    }
    // The 9:30 pm one, if today's isn't done yet.
    const daily = at(day, '21:30')
    if (s.daily && daily > now && (d > 0 || !recallDoneToday())) {
      const sz = SIZES[ov.settings.size]
      today.push({ at: new Date(daily).toISOString(), kind: 'daily', title: 'Daily recall', body: `${sz.mcq} multiple choice${sz.saq ? ` and ${sz.saq} short answer${sz.saq > 1 ? 's' : ''}` : ''}. Tap to start.`, ask: {} })
    }
    // Quick ones every few hours, never in class or close to another reminder.
    const step = s.every * 60 * MIN
    const end = at(day, s.to)
    for (let t = Math.max(at(day, s.from), d === 0 && lastQuiz ? lastQuiz + step : 0); t <= end; t += step) {
      let when = t
      for (let c = inClass(when), i = 0; c && i < 6; c = inClass(when), i++) when = c.end + 10 * MIN
      if (when <= now + 2 * MIN || when > end) continue
      if (today.some((n) => Math.abs(Date.parse(n.at) - when) < Math.min(75 * MIN, step * 0.6))) continue
      const q = teaser(null, used, pool)
      if (!q) break
      today.push({ at: new Date(when).toISOString(), kind: 'quick', title: `Quick one · ${nameOf(q.moduleId)}`, body: q.prompt, ask: { size: 'micro', modules: [q.moduleId], first: q.id } })
    }
    out.push(...today)
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, MOST)
}

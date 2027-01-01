// While the laptop is on at home, it gets the phone ready for tomorrow: a one-minute refresher for the current week of
// each module you have class in. (Quiz questions and Maker pages already travel on their own, and the 3D models are part
// of the phone app.) Refreshers are background work, so they stay inside the weekly limit for it, and each week's is
// only ever made once. PC only.
import { claudeReady, inBackground } from './claude'
import { create, getSetting, list, setSetting } from './db'
import { busyOn } from './phoneQuiz'
import { weekRefresher } from './studyChat'
import type { Material, Module, Note, Week } from '@shared/types'

const REFRESHER = 'Refresher: '
const DAY = 864e5
export type PrepStatus = { day: string; modules: { id: string; name: string; week: number | null; refresher: boolean; questions: number }[] }

/** The next day with a class on it (tomorrow, or Monday on a Friday). */
function nextDay(now: number): { day: Date; ids: string[] } | null {
  const mods = list<Module>('modules', { archived: 0 })
  for (let d = 1; d <= 4; d++) {
    const day = new Date(now + d * DAY)
    day.setHours(12, 0, 0, 0)
    const ids = [...new Set(busyOn(day, mods).map((b) => b.moduleId).filter((x): x is string => !!x))]
    if (ids.length) return { day, ids }
  }
  return null
}
/** The week a module is on: by its dates, or the latest one with anything in it. */
function weekNow(moduleId: string, at: number): Week | null {
  const weeks = list<Week>('weeks', { module_id: moduleId }).sort((a, b) => a.number - b.number)
  const last = weeks.filter((w) => w.start_date && Date.parse(w.start_date) <= at).at(-1)
  if (last && at - Date.parse(last.start_date!) < 14 * DAY) return last
  const full = new Set(list<Material>('materials', { module_id: moduleId }).map((m) => m.week_id))
  return weeks.filter((w) => full.has(w.id)).at(-1) ?? null
}
const titleFor = (w: Week, mod: Module): string => `${REFRESHER}Week ${w.number}${w.title ? `: ${w.title}` : ''} (${mod.name})`.slice(0, 120)
const hasRefresher = (w: Week, mod: Module): boolean => list<Note>('notes', { module_id: mod.id }).some((n) => n.title.startsWith(REFRESHER) && new RegExp(`Week ${w.number}\\b`).test(n.title))

export function prepStatus(now = Date.now()): PrepStatus | null {
  const next = nextDay(now)
  if (!next) return null
  const qs = list<{ module_id: string | null }>('quiz_questions')
  return {
    day: next.day.toISOString(),
    modules: next.ids.flatMap((id) => {
      const mod = list<Module>('modules', { id }).at(0)
      if (!mod) return []
      const w = weekNow(id, next.day.getTime())
      return [{ id, name: mod.name, week: w?.number ?? null, refresher: !!w && hasRefresher(w, mod), questions: qs.filter((q) => q.module_id === id).length }]
    })
  }
}

let busy = false
export async function prepPhone(now = Date.now()): Promise<number> {
  if (busy) return 0
  const next = nextDay(now)
  if (!next) return 0
  busy = true
  let made = 0
  try {
    const tried = getSetting<Record<string, number>>('prep_tried') ?? {}
    for (const id of next.ids) {
      const mod = list<Module>('modules', { id }).at(0)
      const w = weekNow(id, next.day.getTime())
      if (!mod || !w) continue
      if (hasRefresher(w, mod) || now - (tried[w.id] ?? 0) < 3 * DAY || !claudeReady()) continue
      const r = await inBackground(() => weekRefresher(w.id)).catch(() => undefined)
      if (r === undefined) continue // (over the limit, or offline: tomorrow's another chance)
      setSetting('prep_tried', { ...tried, [w.id]: now })
      tried[w.id] = now
      if (!r?.text) continue
      create('notes', { mode: 'study', title: titleFor(w, mod), content: JSON.stringify(toDoc(r.text)), plain_text: r.text, module_id: id })
      made++
    }
  } finally {
    busy = false
  }
  return made
}

/** The small markdown a refresher uses (bold, bullets, lines) as a note's own format. */
export function toDoc(md: string): object {
  const inline = (s: string): object[] =>
    s
      .split(/(\*\*[^*]+\*\*)/)
      .filter(Boolean)
      .map((t) => (/^\*\*.+\*\*$/.test(t) ? { type: 'text', text: t.slice(2, -2), marks: [{ type: 'bold' }] } : { type: 'text', text: t }))
  const out: { type: string; content?: object[] }[] = []
  for (const raw of md.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const item = /^[-*•]\s+(.+)$/.exec(line)
    if (item) {
      const li = { type: 'listItem', content: [{ type: 'paragraph', content: inline(item[1]) }] }
      const last = out.at(-1)
      if (last?.type === 'bulletList') last.content!.push(li)
      else out.push({ type: 'bulletList', content: [li] })
    } else out.push({ type: 'paragraph', content: inline(line.replace(/^#+\s*/, '')) })
  }
  return { type: 'doc', content: out.length ? out : [{ type: 'paragraph' }] }
}

export function startPhonePrep(changed: () => void): void {
  const go = (): void => void prepPhone().then((n) => n && changed()).catch((e) => console.warn('phone prep:', e instanceof Error ? e.message : e))
  setTimeout(go, 6 * 60_000)
  setInterval(go, 2 * 3600_000).unref?.()
}

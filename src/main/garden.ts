// The garden game's bookkeeping: the only place its save changes. What you've earned is worked out from your quizzes
// and focus sessions (which sync), so it's right on the PC and the phone; the save keeps what you've used and own. It
// lives in the synced game_state row, under "garden": the old Pixel Quest save beside it is left as it was.
import { randomUUID } from 'node:crypto'
import {
  earned,
  growCost,
  MAX_LEVEL,
  newGarden,
  openSeed,
  PLANT,
  power,
  RUNS_A_DAY,
  TEAM,
  zoneOf,
  type GardenState,
  type GardenView,
  type RunSetup,
  type Studied
} from '@shared/garden'
import type { GameRow } from '@shared/types'
import { create, getDb, getProfileId, list, update } from './db'

const DAY = 864e5
const pad = (n: number): string => String(n).padStart(2, '0')
const today = (d = new Date()): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function load(): { row: GameRow; all: Record<string, unknown>; g: GardenState } {
  const rows = list<GameRow>('game_state', { owner_id: getProfileId() }).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const read = (r: GameRow): Record<string, unknown> => {
    try {
      const j = JSON.parse(r.state) as unknown
      return j && typeof j === 'object' ? (j as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  // (two devices can each have made a row before syncing: the one with a garden in it)
  const row = rows.find((r) => read(r).garden) ?? rows[0] ?? create<GameRow>('game_state', { currency: 0, state: '{}' })
  const all = read(row)
  const now = new Date().toISOString()
  const saved = all.garden as Partial<GardenState> | undefined
  const g: GardenState = saved?.v === 1 ? { ...newGarden(now), ...saved } : newGarden(now)
  g.team = g.team.filter((id) => PLANT[id] && g.owned[id]).slice(0, TEAM)
  if (saved?.v !== 1) save(row, all, g)
  return { row, all, g }
}
function save(row: GameRow, all: Record<string, unknown>, g: GardenState): void {
  update('game_state', row.id, { state: JSON.stringify({ ...all, garden: g }) })
}
function change<T>(f: (g: GardenState) => T): T {
  const { row, all, g } = load()
  const out = f(g)
  save(row, all, g)
  return out
}

function studied(since: string): Studied {
  const db = getDb()
  const quizzes = (
    db.prepare(`SELECT score, max_score, notes FROM paper_attempts WHERE deleted_at IS NULL AND kind = 'quiz' AND notes LIKE '%"recall":1%' AND created_at >= ?`).all(since) as unknown as { score: number | null; max_score: number | null; notes: string }[]
  ).map((q) => ({ size: /"size":"(\w+)"/.exec(q.notes)?.[1] ?? '', score: q.score ?? 0, max: q.max_score ?? 0 }))
  const focusMin = (db.prepare(`SELECT focused_seconds AS s FROM focus_sessions WHERE deleted_at IS NULL AND started_at >= ? AND focused_seconds >= 1470`).all(since) as unknown as { s: number }[]).map((x) => x.s / 60)
  return { quizzes, focusMin }
}
/** A test within a week: its boss, weaker for every question of that module you've got right this past week. */
function examBoss(g: GardenState): GardenView['exam'] {
  const now = Date.now()
  const e = getDb()
    .prepare(
      `SELECT a.id, a.title, a.due_at, a.module_id, m.name AS module FROM assessments a JOIN modules m ON m.id = a.module_id
       WHERE a.deleted_at IS NULL AND m.deleted_at IS NULL AND a.score_pct IS NULL AND a.kind IN ('exam', 'quiz') AND a.due_at > ? AND a.due_at < ? ORDER BY a.due_at`
    )
    .all(new Date(now).toISOString(), new Date(now + 7 * DAY).toISOString()) as unknown as { id: string; title: string; due_at: string; module_id: string; module: string }[]
  const x = e.find((a) => !g.exams.includes(a.id))
  if (!x) return null
  // (a mixed quiz is saved under its first question's module: counted by the questions themselves instead)
  const r = getDb()
    .prepare(`SELECT COUNT(*) AS n FROM quiz_questions WHERE deleted_at IS NULL AND module_id = ? AND times_right > 0 AND repetitions > 0 AND updated_at >= ?`)
    .get(x.module_id, new Date(now - 7 * DAY).toISOString()) as { n: number }
  return { id: x.id, title: x.title, module: x.module, days: Math.max(0, Math.ceil((Date.parse(x.due_at) - now) / DAY)), right: r.n, hp: Math.max(0.1, 1 - r.n * 0.03) }
}
function view(g: GardenState, away: GardenView['away'] = null): GardenView {
  const e = earned(studied(g.since))
  return {
    state: g,
    runs: Math.max(0, e.runs + g.runsGiven - g.runsUsed),
    seeds: Math.max(0, e.seeds + g.seedsGiven - g.seedsUsed),
    light: Math.max(0, e.light - g.lightUsed),
    runsToday: g.day.date === today() ? g.day.runs : 0,
    exam: examBoss(g),
    away
  }
}

export const gardenView = (): GardenView => view(load().g)
/** Opening the page: what your plants did while you were gone (a seed for most of a day's watch, one at a time). */
export function visitGarden(): GardenView {
  const { row, all, g } = load()
  const hours = (Date.now() - Date.parse(g.visit)) / 3600e3
  if (hours < 1) return view(g)
  const seeds = hours >= 16 ? 1 : 0
  // (short gaps add up: the clock only restarts when a seed is found)
  if (!seeds) return view(g, { hours: Math.floor(hours), seeds: 0 })
  g.seedsGiven += seeds
  g.visit = new Date().toISOString()
  save(row, all, g)
  return view(g, { hours: Math.min(72, Math.floor(hours)), seeds })
}
export function plantSeed(): { id: string; isNew: boolean; view: GardenView } {
  if (gardenView().seeds < 1) throw new Error('No seeds left. A quick quiz earns one.')
  const r = change((g) => {
    const { id, pity } = openSeed(g.pity, Math.random)
    g.pity = pity
    g.seedsUsed++
    const isNew = !g.owned[id]
    g.owned[id] = isNew ? { lv: 1, n: 1 } : { ...g.owned[id], n: g.owned[id].n + 1 }
    if (isNew && g.team.length < TEAM) g.team.push(id)
    return { id, isNew }
  })
  return { ...r, view: gardenView() }
}
export function setTeam(ids: string[]): GardenView {
  change((g) => {
    const team = [...new Set(ids.map(String))].filter((id) => PLANT[id] && g.owned[id]).slice(0, TEAM)
    if (team.length) g.team = team
  })
  return gardenView()
}
export function growPlant(id: string): GardenView {
  const v = gardenView()
  const o = v.state.owned[id]
  if (!o || !PLANT[id]) throw new Error('You don’t have that plant.')
  if (o.lv >= MAX_LEVEL) throw new Error('It’s fully grown.')
  if (v.light < growCost(o.lv)) throw new Error('Not enough light. Every right answer in a quiz gives one.')
  change((g) => {
    g.lightUsed += growCost(o.lv)
    g.owned[id] = { ...g.owned[id], lv: g.owned[id].lv + 1 }
  })
  return gardenView()
}
/** Starts a run (it's used up now, so closing the game doesn't give it back). */
export function startRun(kind: 'stage' | 'exam'): RunSetup {
  const v = gardenView()
  if (v.runsToday >= RUNS_A_DAY) throw new Error('That’s today’s five runs. More tomorrow.')
  if (v.runs < 1) throw new Error('No runs left. A quick quiz earns one.')
  if (kind === 'exam' && !v.exam) throw new Error('There’s no exam boss right now.')
  const id = randomUUID()
  change((g) => {
    g.runsUsed++
    g.day = { date: today(), runs: v.runsToday + 1 }
    g.run = { id, kind, stage: g.stage, ...(kind === 'exam' ? { exam: v.exam!.id } : {}) }
  })
  const g = v.state
  const team = g.team.map((x) => ({ id: x, power: power(g.owned[x].lv, g.owned[x].n) }))
  const z = zoneOf(g.stage)
  return { id, kind, stage: g.stage, team, boss: kind === 'exam' ? { name: v.exam!.title, hp: v.exam!.hp } : z.boss ? { name: `Keeper of ${z.name}`, hp: 1 } : null }
}
/** A run's end. Winning moves you on; a zone's boss leaves 2 seeds, an exam's boss 3. */
export function finishRun(id: string, won: boolean): { seeds: number; view: GardenView } {
  const seeds = change((g) => {
    const r = g.run
    if (!r || r.id !== id) return 0
    g.run = null
    if (!won) return 0
    let n = 0
    if (r.kind === 'exam') {
      n = 3
      if (r.exam) g.exams = [...g.exams, r.exam].slice(-40)
    } else {
      if (zoneOf(r.stage).boss) n = 2
      g.stage = Math.max(g.stage, r.stage + 1)
      g.best = Math.max(g.best, r.stage)
    }
    g.seedsGiven += n
    return n
  })
  return { seeds, view: gardenView() }
}

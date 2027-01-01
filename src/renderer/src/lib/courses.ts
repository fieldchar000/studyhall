// Which week a module is in, and the pages that live inside Courses (any of them can be pinned to the menu).

import { useSyncExternalStore } from 'react'
import type { Week } from '@shared/types'
import type { Route } from './nav'

const DAY = 864e5
/** The week they're in: by the weeks' dates, else the latest one with something in it. */
export function currentWeek(weeks: Week[], filled: Set<string>, now = Date.now()): Week | null {
  const ws = [...weeks].sort((a, b) => a.number - b.number)
  const dated = ws.filter((w) => w.start_date && Date.parse(w.start_date) <= now)
  const last = dated.sort((a, b) => a.start_date!.localeCompare(b.start_date!)).at(-1)
  // (a fortnight past the last date, the dates have stopped being kept)
  if (last && now - Date.parse(last.start_date!) < 14 * DAY) return last
  return ws.filter((w) => filled.has(w.id)).at(-1) ?? ws[0] ?? null
}

export type Inside = { id: string; label: string; icon: string; route: Route; what: string }
export const INSIDE: Inside[] = [
  { id: 'make', label: 'Maker', icon: 'spark', route: { name: 'make' }, what: 'Visualise something from your modules' },
  { id: 'explore', label: 'Explorer', icon: 'cube', route: { name: 'explore' }, what: '3D body parts, cells and machines' },
  { id: 'materials', label: 'Materials', icon: 'materials', route: { name: 'materials' }, what: 'Every file and note, all modules' },
  { id: 'guides', label: 'Guides', icon: 'book', route: { name: 'guides' }, what: 'HTML guides and one-minute refreshers' },
  { id: 'flashcards', label: 'Flashcards', icon: 'cards', route: { name: 'flashcards' }, what: 'Your decks' },
  { id: 'exams', label: 'Exam Prep', icon: 'exam', route: { name: 'exams' }, what: 'Past papers and mark schemes' },
  { id: 'videos', label: 'Videos', icon: 'play', route: { name: 'videos' }, what: 'Saved lectures and clips' },
  { id: 'grades', label: 'Grades', icon: 'grades', route: { name: 'grades' }, what: 'Marks, averages and targets' },
  { id: 'modules', label: 'Edit modules', icon: 'modules', route: { name: 'modules' }, what: 'Names, colours, weeks, archive' }
]

const KEY = 'menu.pins'
const read = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
let pins = read()
const listeners = new Set<() => void>()
export const usePins = (): string[] =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => pins
  )
export function togglePin(id: string): void {
  pins = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id]
  localStorage.setItem(KEY, JSON.stringify(pins))
  listeners.forEach((l) => l())
}

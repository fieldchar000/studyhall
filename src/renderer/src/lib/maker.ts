// The Maker's state outside its page: what's being made right now (it carries on while you look at something else), and
// which made pages are open as tabs.

import { useSyncExternalStore } from 'react'
import type { Material } from '@shared/types'
import { api, notifyChanged } from './data'
import { navigate } from './nav'

export const isMade = (m: Pick<Material, 'file_name'>): boolean => /^made-/.test(m.file_name)
export type MakeInput = { ask: string; moduleId: string | null; weekId: string | null; form?: string; model?: string }
type State = { stage: string | null; error: string; input: MakeInput | null; changing: string | null; tabs: string[] }

const KEY = 'maker.tabs'
const saved = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}
let s: State = { stage: null, error: '', input: null, changing: null, tabs: saved() }
const subs = new Set<() => void>()
function set(p: Partial<State>): void {
  s = { ...s, ...p }
  if (p.tabs) localStorage.setItem(KEY, JSON.stringify(p.tabs))
  subs.forEach((f) => f())
}
export const useMaker = (): State =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => s
  )
export const openTab = (id: string): void => void (s.tabs.includes(id) || set({ tabs: [...s.tabs, id].slice(-8) }))
export const closeTab = (id: string): void => set({ tabs: s.tabs.filter((t) => t !== id) })
export const clearError = (): void => set({ error: '' })
const clean = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

let listening = false
function listen(): void {
  if (!listening) api.maker.onStage((stage) => s.stage != null && set({ stage }))
  listening = true
}
export async function make(input: MakeInput): Promise<void> {
  if (s.stage != null) return
  listen()
  set({ stage: 'Starting', error: '', input, changing: null })
  const from = location.hash
  try {
    const id = await api.maker.make(input)
    notifyChanged('materials')
    openTab(id)
    set({ stage: null, input: null })
    // (straight to it, unless you've gone to do something else)
    if (location.hash === from) navigate({ name: 'make', id })
  } catch (e) {
    set({ stage: null, error: clean(e) })
  }
}
export async function change(id: string, ask: string, model?: string): Promise<boolean> {
  if (s.stage != null) return false
  listen()
  set({ stage: 'Starting', error: '', changing: id })
  try {
    await api.maker.change(id, ask, model)
    notifyChanged('materials')
    set({ stage: null, changing: null })
    return true
  } catch (e) {
    set({ stage: null, changing: null, error: clean(e) })
    return false
  }
}
/** "visualise the cardiac cycle", "show me osmosis in 3D", "make a simulation of…": for the Maker, not the chat. */
export const wantsPage = (q: string): boolean => /^(please |can you |could you |nova,? )*(visuali[sz]e|simulate|(make|build|create|draw) (me )?(an? |the )?(\w+ ){0,2}(simulation|diagram|3d model|visuali[sz]ation|interactive)|show me .{3,80}\bin 3d\b)/i.test(q.trim())

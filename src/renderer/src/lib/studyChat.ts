// What the chat beside your work knows about where you are: the page (or guide, or file) on screen and the text you've
// highlighted. A guide or a file viewer says what it's showing (setChatPlace); otherwise it's the page itself.

import { useSyncExternalStore } from 'react'
import type { ChatContext } from '../../../main/studyChat'

type Place = { title: string; materialId?: string | null; moduleId?: string | null; read?: () => Promise<Partial<ChatContext>> }
type State = { open: boolean; selection: string; place: Place | null; ask: { q: string; n: number } | null; blank: number }
let s: State = { open: false, selection: '', place: null, ask: null, blank: 0 }
const listeners = new Set<() => void>()
const set = (p: Partial<State>): void => {
  s = { ...s, ...p }
  document.documentElement.classList.toggle('chat-open', s.open)
  listeners.forEach((l) => l())
}
export const useChatState = (): State =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => s
  )
export const openChat = (open = true): void => set({ open })
export const toggleChat = (): void => set({ open: !s.open })
export const setSelection = (selection: string): void => void (selection !== s.selection && set({ selection }))
/** Opens the chat and sends this (about what's highlighted, if anything). */
export const askInChat = (q: string): void => set({ open: true, ask: { q, n: (s.ask?.n ?? 0) + 1 } })
/** "My mind went blank": a refresher on what's on screen. */
export const wentBlank = (): void => set({ open: true, blank: s.blank + 1 })
/** Says what's on screen; returns a function that takes it back (when it closes). */
export function setChatPlace(place: Place): () => void {
  const before = s.place
  set({ place, selection: '' })
  return () => {
    if (s.place === place) set({ place: before, selection: '' })
  }
}

/** Where they are now, with the words on the page. */
export async function chatContext(): Promise<ChatContext> {
  const p = s.place
  if (p) {
    const more = (await p.read?.().catch(() => null)) ?? {}
    return { title: p.title, materialId: p.materialId, moduleId: p.moduleId, ...more, selection: s.selection || more.selection || '' }
  }
  const main = document.querySelector<HTMLElement>('main .page-scroll')
  // (what's typed in a note's title box isn't part of the page's text)
  const title = document.querySelector<HTMLInputElement>('main input[placeholder="Untitled note"]')?.value || document.querySelector('main h1')?.textContent || 'Studyhall'
  return { title: title.trim(), text: (main?.innerText ?? '').replace(/\n{2,}/g, '\n').slice(0, 9000), selection: s.selection }
}

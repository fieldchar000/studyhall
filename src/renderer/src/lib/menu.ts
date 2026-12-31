// The PC's menu: hidden until you move to the left edge (or press Ctrl+B), then it slides in over the page like a
// window. Pinned (the pin at its top), it stays beside the page as before. This PC only.

import { useSyncExternalStore } from 'react'

type Menu = { pinned: boolean; open: boolean }
const KEY = 'sh-menu-pinned'
let m: Menu = { pinned: localStorage.getItem(KEY) === '1', open: false }
const listeners = new Set<() => void>()
const set = (p: Partial<Menu>): void => {
  m = { ...m, ...p }
  listeners.forEach((l) => l())
}
export const openMenu = (open: boolean): void => void (open !== m.open && set({ open }))
export const toggleMenu = (): void => void (m.pinned ? pinMenu(false) : set({ open: !m.open }))
export function pinMenu(pinned: boolean): void {
  localStorage.setItem(KEY, pinned ? '1' : '0')
  set({ pinned, open: false })
}
export const useMenu = (): Menu =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => m
  )

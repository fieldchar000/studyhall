// Cards that lean towards the mouse, with a light that follows it across the glass. One listener for the whole app:
// it finds the card under the mouse, so pages need no changes. Big cards only get the light (tilting them would make
// reading and dragging awkward), and nothing leans while you type, drag, or have a dialog open.

import { isPhoneApp } from '@/lib/platform'

const MAX_W = 760
const MAX_H = 460
// Things that measure themselves on screen, or that you work inside: these must stay still.
const STILL = '[data-modal], .fc, .react-flow, canvas, iframe, video, textarea, select, [contenteditable="true"], [data-still]'

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const canMove = (): boolean => document.documentElement.dataset.depth === 'full' && !reduced.matches

type Lean = { el: HTMLElement; rx: number; ry: number; z: number; tx: number; ty: number; tz: number }

export function startTilt(): () => void {
  if (isPhoneApp()) return () => {}
  const moving = new Map<HTMLElement, Lean>()
  let lit: HTMLElement | null = null
  let raf = 0

  const mayLean = (el: HTMLElement, w: number, h: number): boolean =>
    w <= MAX_W && h <= MAX_H && !el.closest('[data-modal], .fc, [data-still]') && !el.querySelector(STILL) && !el.contains(document.activeElement?.closest('input') ?? null)

  const frame = (): void => {
    raf = 0
    for (const l of moving.values()) {
      l.rx += (l.tx - l.rx) * 0.16
      l.ry += (l.ty - l.ry) * 0.16
      l.z += (l.tz - l.z) * 0.16
      const resting = !l.tz && Math.abs(l.rx) + Math.abs(l.ry) + l.z < 0.05
      if (resting || !l.el.isConnected) {
        l.el.style.transform = ''
        l.el.classList.remove('leaning')
        moving.delete(l.el)
      } else l.el.style.transform = `perspective(900px) translateZ(${l.z.toFixed(2)}px) rotateX(${l.rx.toFixed(2)}deg) rotateY(${l.ry.toFixed(2)}deg)`
    }
    if (moving.size) raf = requestAnimationFrame(frame)
  }
  const run = (): void => {
    if (!raf && moving.size) raf = requestAnimationFrame(frame)
  }
  const settle = (keep?: HTMLElement): void => {
    for (const l of moving.values()) if (l.el !== keep) l.tx = l.ty = l.tz = 0
    run()
  }
  const unlight = (): void => {
    lit?.style.removeProperty('--mx')
    lit?.style.removeProperty('--my')
    lit = null
  }

  const move = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' || !canMove()) {
      settle()
      return unlight()
    }
    const card = (e.target as Element | null)?.closest?.<HTMLElement>('.card') ?? null
    if (card !== lit) unlight()
    if (!card) return settle()
    lit = card
    const r = card.getBoundingClientRect()
    const x = (e.clientX - r.left) / Math.max(1, r.width)
    const y = (e.clientY - r.top) / Math.max(1, r.height)
    card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`)
    card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`)
    // (a card already moved by something else, like one being dragged, is left alone)
    const known = moving.get(card)
    if (e.buttons || !mayLean(card, card.offsetWidth, card.offsetHeight) || (!known && card.style.transform)) return settle()
    const l = known ?? { el: card, rx: 0, ry: 0, z: 0, tx: 0, ty: 0, tz: 0 }
    const most = 5.5 - 3 * Math.min(1, card.offsetWidth / MAX_W) // smaller cards lean further
    l.tx = (0.5 - y) * 2 * most
    l.ty = (x - 0.5) * 2 * most
    l.tz = 8
    if (!known) {
      moving.set(card, l)
      card.classList.add('leaning')
    }
    settle(card)
  }
  // Before a click opens a dialog inside the card, put it straight (a dialog is placed by the nearest moved parent).
  const flat = (): void => {
    for (const l of moving.values()) {
      l.el.style.transform = ''
      l.el.classList.remove('leaning')
    }
    moving.clear()
  }
  const leave = (): void => {
    settle()
    unlight()
  }
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('click', flat, true)
  document.addEventListener('dragstart', flat, true)
  document.addEventListener('pointerleave', leave)
  window.addEventListener('blur', leave)
  return () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('click', flat, true)
    document.removeEventListener('dragstart', flat, true)
    document.removeEventListener('pointerleave', leave)
    window.removeEventListener('blur', leave)
    cancelAnimationFrame(raf)
    flat()
    unlight()
  }
}

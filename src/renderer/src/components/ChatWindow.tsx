// What makes the Claude chat a window of its own: moving and resizing it, your plan's usage along the top, and the model.

import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import type { ClaudeStatus } from '@shared/types'
import { api } from '@/lib/data'

type Box = { x: number; y: number; w: number; h: number }
const KEY = 'chat.box'
const fitted = (b: Box): Box => {
  const w = Math.max(320, Math.min(b.w, window.innerWidth - 16))
  const h = Math.max(340, Math.min(b.h, window.innerHeight - 16))
  return { w, h, x: Math.max(8, Math.min(b.x, window.innerWidth - w - 8)), y: Math.max(8, Math.min(b.y, window.innerHeight - h - 8)) }
}
function saved(): Box {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) ?? '') as Box
    if ([b.x, b.y, b.w, b.h].every(Number.isFinite)) return fitted(b)
  } catch {
    // (first time)
  }
  return fitted({ w: 410, h: 620, x: window.innerWidth - 434, y: window.innerHeight - 644 })
}

/** Where the window is: drag it by its header, resize it by its corner. Remembered for next time. */
export function useFloating(ref: RefObject<HTMLElement | null>, on: boolean): { style?: CSSProperties; handle: { onPointerDown?: (e: ReactPointerEvent) => void } } {
  const [box, setBox] = useState<Box>(saved)
  useEffect(() => void localStorage.setItem(KEY, JSON.stringify(box)), [box])
  useEffect(() => {
    const fit = (): void => setBox((b) => fitted(b))
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!on || !el) return
    const ro = new ResizeObserver(() => {
      const w = el.offsetWidth
      const h = el.offsetHeight
      if (w && h) setBox((b) => (Math.abs(b.w - w) > 1 || Math.abs(b.h - h) > 1 ? { ...b, w, h } : b))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [on, ref])
  if (!on) return { handle: {} }
  return {
    style: { left: box.x, top: box.y, width: box.w, height: box.h },
    handle: {
      onPointerDown: (e) => {
        if (e.button !== 0 || (e.target as Element).closest('button')) return
        const el = e.currentTarget as HTMLElement
        const from = { x: e.clientX - box.x, y: e.clientY - box.y }
        el.setPointerCapture(e.pointerId)
        const move = (m: PointerEvent): void => setBox((b) => fitted({ ...b, x: m.clientX - from.x, y: m.clientY - from.y }))
        const up = (): void => {
          el.removeEventListener('pointermove', move)
          el.removeEventListener('pointerup', up)
          el.removeEventListener('pointercancel', up)
        }
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerup', up)
        el.addEventListener('pointercancel', up)
      }
    }
  }
}

export type ChatModel = 'haiku' | 'sonnet' | 'opus'
const MODELS: { m: ChatModel; label: string; hint: string }[] = [
  { m: 'haiku', label: 'Haiku', hint: 'Fastest, uses the least' },
  { m: 'sonnet', label: 'Sonnet', hint: 'Best for studying' },
  { m: 'opus', label: 'Opus', hint: 'For the hardest questions, uses the most' }
]
export function useChatModel(): [ChatModel, (m: ChatModel) => void] {
  const [m, setM] = useState<ChatModel>(() => MODELS.find((x) => x.m === localStorage.getItem('chat.model'))?.m ?? 'sonnet')
  return [
    m,
    (v) => {
      localStorage.setItem('chat.model', v)
      setM(v)
    }
  ]
}
export function ModelPick({ value, onChange }: { value: ChatModel; onChange: (m: ChatModel) => void }): React.JSX.Element {
  return (
    <select value={value} aria-label="Model" title={MODELS.find((x) => x.m === value)?.hint} onChange={(e) => onChange(e.target.value as ChatModel)}>
      {MODELS.map((x) => (
        <option key={x.m} value={x.m} title={x.hint}>
          {x.label}
        </option>
      ))}
    </select>
  )
}

export function useClaude(): ClaudeStatus | null {
  const [s, setS] = useState<ClaudeStatus | null>(null)
  useEffect(() => {
    void api.claude.status().then(setS)
    return api.claude.onStatus(setS)
  }, [])
  return s
}
const back = (iso: string | null | undefined): string => {
  const ms = iso ? Date.parse(iso) - Date.now() : NaN
  if (!(ms > 0)) return ''
  const h = ms / 3_600_000
  return h < 1 ? `back to 0% in ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `back to 0% in ${Math.round(h)} h` : `back to 0% in ${Math.round(h / 24)} days`
}
/** Your plan's 5-hour and weekly use, as Claude reports them. A reading whose window has since reset isn't shown. */
export function UsageBars({ model }: { model?: ReactNode }): React.JSX.Element {
  const s = useClaude()
  const [bg, setBg] = useState(0)
  useEffect(() => {
    void api.claude.refreshUsage().catch(() => null)
    void api.chat.background().then(setBg)
  }, [])
  const u = s?.usage
  const live = (v: number | null | undefined, resets: string | null | undefined): number | null => (v == null || (resets && Date.parse(resets) < Date.now()) ? null : v)
  const rows = [
    { name: '5 hours', v: live(u?.fiveHour, u?.fiveHourResets), tip: back(u?.fiveHourResets) },
    { name: 'Week', v: live(u?.sevenDay, u?.sevenDayResets), tip: [back(u?.sevenDayResets), bg >= 0.1 ? `about ${bg.toFixed(1)}% was background work` : ''].filter(Boolean).join(', ') }
  ]
  return (
    <div className="chat-usage">
      {rows.map((r) => (
        <div key={r.name} title={r.tip || undefined}>
          <span>{r.name}</span>
          <div role="img" aria-label={`${r.name}: ${r.v == null ? 'not known yet' : `${Math.round(r.v)}% used`}`}>
            <i className={(r.v ?? 0) >= 80 ? 'high' : ''} style={{ width: `${Math.min(100, r.v ?? 0)}%` }} />
          </div>
          <b>{r.v == null ? '–' : `${Math.round(r.v)}%`}</b>
        </div>
      ))}
      {model}
    </div>
  )
}

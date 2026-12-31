// A run of the garden game, filling the screen. One thumb: drag anywhere and the ship moves with it (or the mouse, or
// WASD/arrows). Attacks happen by themselves. It pauses when you leave the app.

import { useEffect, useRef, useState } from 'react'
import { PLANT, zoneOf, type RunSetup } from '@shared/garden'
import { Icon } from '@/components/ui'
import { choose, newGame, step, type Game, type Option } from './engine'
import { draw, fit, setSafe } from './draw'
import { PlantArt } from './PlantArt'
import { play as sound } from './sound'

type End = { won: boolean; why: string; kills: number; secs: number }
export function GardenRun({ setup, onEnd, onLeave }: { setup: RunSetup; onEnd: (r: End) => Promise<string>; onLeave: () => void }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<Game | null>(null)
  const [options, setOptions] = useState<Option[] | null>(null)
  const [paused, setPaused] = useState(false)
  const [end, setEnd] = useState<End | null>(null)
  const [prize, setPrize] = useState('')
  const pause = useRef(false)
  pause.current = paused
  const endRef = useRef(onEnd)
  endRef.current = onEnd

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d', { alpha: false })!
    const css = getComputedStyle(document.documentElement)
    setSafe(parseFloat(css.getPropertyValue('--safe-top')) || 0, parseFloat(css.getPropertyValue('--safe-bottom')) || 0)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let dpr = 1
    let f = fit(1, 1, 1)
    const size = (): void => {
      const cw = el.clientWidth
      const ch = el.clientHeight
      dpr = Math.min(2, window.devicePixelRatio || 1)
      el.width = Math.round(cw * dpr)
      el.height = Math.round(ch * dpr)
      game.current ??= newGame(setup, (cw / ch) * 800)
      f = fit(cw, ch, game.current.W)
    }
    size()
    const g = game.current!
    ;(window as unknown as { __run?: Game }).__run = g // (for automated tests)
    window.addEventListener('resize', size)

    // Moving: a drag moves the ship by as much as the finger moved; a mouse leads it.
    const keys = new Set<string>()
    let to: { x: number; y: number } | null = null
    let drag: { id: number; x: number; y: number } | null = null
    const field = (e: PointerEvent): { x: number; y: number } => ({ x: (e.clientX - f.ox) / f.scale, y: (e.clientY - f.oy) / f.scale })
    const inside = (p: { x: number; y: number }): { x: number; y: number } => ({ x: Math.max(16, Math.min(g.W - 16, p.x)), y: Math.max(20, Math.min(716, p.y)) })
    const down = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse') return
      const p = field(e)
      drag = { id: e.pointerId, ...p }
      to = { x: g.ship.x, y: g.ship.y }
      el.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent): void => {
      const p = field(e)
      if (e.pointerType === 'mouse') to = inside(p)
      else if (drag && drag.id === e.pointerId && to) {
        to = inside({ x: to.x + (p.x - drag.x) * 1.35, y: to.y + (p.y - drag.y) * 1.35 })
        drag.x = p.x
        drag.y = p.y
      }
    }
    const up = (e: PointerEvent): void => {
      if (drag?.id === e.pointerId) {
        drag = null
        to = null
      }
    }
    const MOVES: Record<string, [number, number]> = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] }
    const key = (e: KeyboardEvent): void => {
      const k = e.key.toLowerCase()
      if (MOVES[k]) {
        e.preventDefault()
        if (e.type === 'keydown') {
          keys.add(k)
          to = null
        } else keys.delete(k)
      } else if (e.type === 'keydown' && g.choice && ['1', '2', '3'].includes(k) && g.choice[Number(k) - 1]) take(g.choice[Number(k) - 1].id)
      else if (e.type === 'keydown' && (k === 'escape' || k === 'p') && !g.over) {
        e.stopPropagation()
        setPaused((p) => !p)
      }
    }
    const hide = (): void => {
      keys.clear()
      if (!g.over) setPaused(true)
    }
    const seen = (): void => void (document.hidden && hide())
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key, true)
    window.addEventListener('keyup', key, true)
    window.addEventListener('blur', hide)
    document.addEventListener('visibilitychange', seen)

    let last = performance.now()
    let owed = 0
    let raf = 0
    let shown = false
    let finished = false
    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!pause.current && !g.choice && !g.over) {
        owed += dt
        const dir = { x: 0, y: 0 }
        for (const k of keys) {
          dir.x += MOVES[k][0]
          dir.y += MOVES[k][1]
        }
        for (let i = 0; owed >= 1 / 60 && i < 6; i++) {
          step(g, 1 / 60, { dir, to })
          owed -= 1 / 60
          if (g.choice || g.over) owed = 0
        }
        if (owed > 0.1) owed = 0
      } else if (g.over) for (const x of g.fx) x.left -= dt
      if (g.news.length) {
        for (const n of new Set(g.news)) sound(n)
        if (g.news.includes('hurt')) navigator.vibrate?.(35)
        g.news.length = 0
      }
      if (!!g.choice !== shown) {
        shown = !!g.choice
        setOptions(g.choice)
      }
      draw(ctx, g, f, dpr, now / 1000, still)
      if (g.over && !finished) {
        finished = true
        const r = { won: g.over.won, why: g.over.why, kills: g.kills, secs: Math.round(g.t) }
        void endRef.current(r).then(setPrize, () => {})
        setTimeout(() => setEnd(r), 700)
      }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', size)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keyup', key, true)
      window.removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [setup])

  const take = (id: string): void => {
    if (game.current) choose(game.current, id)
    setOptions(null)
  }
  const z = zoneOf(setup.stage)
  const place = setup.kind === 'exam' ? setup.boss!.name : `${z.name}, ${z.boss ? 'boss' : `wave ${z.wave}`}`
  return (
    <div className="garden-run" role="dialog" aria-label={place}>
      <canvas ref={canvas} />
      {!end && (
        <button className="garden-pause" aria-label="Pause" onClick={() => setPaused(true)}>
          <Icon name="pause" size={18} />
        </button>
      )}
      {options && !paused && (
        <div className="garden-over">
          <h2>Pick one</h2>
          <div className="flex w-full max-w-md flex-col gap-2.5">
            {options.map((o) => (
              <button key={o.id} className="garden-option" onClick={() => take(o.id)}>
                {o.plant ? <PlantArt id={o.plant} size={44} /> : <Icon name={o.id === 'heart' ? 'heart' : o.id === 'speed' ? 'rocket' : 'spark'} size={26} className="mx-2" />}
                <span className="min-w-0 flex-1 text-left">
                  <b className="block">{o.title}</b>
                  <span className="block text-[13px] opacity-75">{o.text}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {paused && !end && (
        <div className="garden-over">
          <h2>Paused</h2>
          <button className="btn-primary" autoFocus onClick={() => setPaused(false)}>
            Keep flying
          </button>
          <button className="btn" onClick={onLeave}>
            Leave (this run is used up)
          </button>
        </div>
      )}
      {end && (
        <div className="garden-over">
          <h2>{end.won ? (setup.boss ? `${setup.boss.name} is beaten` : 'The planet is safe') : end.why === 'planet' ? 'They reached the planet' : 'Your ship went down'}</h2>
          <p className="text-sm opacity-80">
            {end.kills} enemies in {Math.floor(end.secs / 60)}:{String(end.secs % 60).padStart(2, '0')}
          </p>
          {prize && <p className="font-medium">{prize}</p>}
          {!end.won && <p className="max-w-xs text-center text-sm opacity-80">Grow {PLANT[setup.team[0]?.id]?.name ?? 'your plants'} with light from right answers, or try another team.</p>}
          <button className="btn-primary" autoFocus onClick={onLeave}>
            Back to the garden
          </button>
        </div>
      )}
    </div>
  )
}

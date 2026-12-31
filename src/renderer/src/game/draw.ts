// Drawing the garden game on a canvas: soft, slightly glowing plants in the app's night-sky colours. Glows are painted
// once into small pictures and stamped, so a full screen of enemies stays smooth on a phone.

import type { Plant } from '@shared/garden'
import { zoneOf } from '@shared/garden'
import { H, RUN_SECS, seat, type Enemy, type Game } from './engine'

type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2
const tone = (h: number, l: number, a = 1, s = 40): string => `hsl(${h} ${s}% ${l}% / ${a})`

const stamps = new Map<string, HTMLCanvasElement>()
function stamp(key: string, size: number, paint: (c: Ctx, s: number) => void): HTMLCanvasElement {
  let c = stamps.get(key)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = Math.ceil(size)
    paint(c.getContext('2d')!, size)
    if (stamps.size > 400) stamps.clear()
    stamps.set(key, c)
  }
  return c
}
/** A soft round glow. */
function glow(ctx: Ctx, x: number, y: number, r: number, hue: number, a: number, l = 72): void {
  const h = Math.round(hue / 10) * 10
  const g = stamp(`g${h}:${l}`, 64, (c) => {
    const f = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    f.addColorStop(0, tone(h, l, 0.9))
    f.addColorStop(0.35, tone(h, l, 0.32))
    f.addColorStop(1, tone(h, l, 0))
    c.fillStyle = f
    c.fillRect(0, 0, 64, 64)
  })
  ctx.globalAlpha = a
  ctx.drawImage(g, x - r, y - r, r * 2, r * 2)
  ctx.globalAlpha = 1
}
const dot = (c: Ctx, x: number, y: number, r: number): void => {
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}
function petal(c: Ctx, a: number, len: number, wide: number): void {
  c.save()
  c.rotate(a)
  c.beginPath()
  c.moveTo(0, 0)
  c.bezierCurveTo(wide, -len * 0.3, wide * 0.8, -len * 0.85, 0, -len)
  c.bezierCurveTo(-wide * 0.8, -len * 0.85, -wide, -len * 0.3, 0, 0)
  c.fill()
  c.restore()
}

/** A plant's flower, centred on 0,0, about `s` across. Every plant has its own petals, from its name. */
export function paintPlant(c: Ctx, p: Plant, s: number, dim = false): void {
  const seed = [...p.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const v = (n: number, k: number): number => ((seed >> k) % n) // small differences
  const r = s / 2
  const sat = dim ? 8 : 39
  const back = tone(p.hue, dim ? 30 : 45, 1, sat)
  const mid = tone(p.hue + 8, dim ? 38 : 66, 1, sat)
  const lite = tone(p.hue + 18, dim ? 48 : 86, 1, sat)
  const leaf = tone(150, dim ? 24 : 38, 1, dim ? 6 : 26)
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const leaves = (n: number, len: number): void => {
    c.fillStyle = leaf
    for (let i = 0; i < n; i++) petal(c, Math.PI + (i - (n - 1) / 2) * 0.75, len, r * 0.2)
  }
  const ring = (n: number, len: number, wide: number, fill: string, off = 0): void => {
    c.fillStyle = fill
    for (let i = 0; i < n; i++) petal(c, off + (i / n) * TAU, len, wide)
  }
  if (p.form === 'bloom') {
    leaves(2, r * 0.95)
    const n = 6 + v(4, 3)
    ring(n, r * 0.92, r * 0.26, back)
    ring(n, r * 0.66, r * 0.2, mid, Math.PI / n)
    c.fillStyle = lite
    dot(c, 0, 0, r * 0.22)
  } else if (p.form === 'lily') {
    leaves(3, r * 0.9)
    ring(6, r * 0.98, r * 0.17, back)
    ring(3, r * 0.9, r * 0.2, mid, v(3, 5) * 0.2)
    c.strokeStyle = lite
    c.lineWidth = s * 0.03
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48)
      c.stroke()
      c.fillStyle = lite
      dot(c, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, s * 0.035)
    }
  } else if (p.form === 'orchid') {
    leaves(2, r)
    ring(3, r * 0.95, r * 0.24, back, 0)
    ring(2, r * 0.85, r * 0.4, mid, Math.PI / 2)
    c.fillStyle = p.id === 'blackhole' || p.id === 'eclipse' ? (dim ? '#1b2033' : '#060914') : lite
    dot(c, 0, 0, r * 0.3)
    c.strokeStyle = lite
    c.lineWidth = s * 0.035
    c.beginPath()
    c.arc(0, 0, r * 0.31, 0.3, TAU - 0.5)
    c.stroke()
  } else if (p.form === 'pod') {
    leaves(3, r)
    const n = 1 + v(3, 4) * 2
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? 0 : (i / n) * TAU
      const d = n === 1 ? 0 : r * 0.42
      const q = n === 1 ? r * 0.62 : r * (0.52 - n * 0.045)
      c.fillStyle = back
      dot(c, Math.sin(a) * d, -Math.cos(a) * d, q)
      c.fillStyle = mid
      dot(c, Math.sin(a) * d - q * 0.15, -Math.cos(a) * d - q * 0.15, q * 0.7)
      c.fillStyle = lite
      dot(c, Math.sin(a) * d - q * 0.3, -Math.cos(a) * d - q * 0.32, q * 0.22)
    }
  } else if (p.form === 'shroom') {
    c.fillStyle = lite
    c.fillRect(-r * 0.16, 0, r * 0.32, r * 0.8)
    c.fillStyle = back
    c.beginPath()
    c.ellipse(0, 0, r * 0.88, r * 0.72, 0, Math.PI, TAU)
    c.closePath()
    c.fill()
    c.fillStyle = mid
    dot(c, -r * 0.4, -r * 0.22, r * 0.14)
    dot(c, r * 0.08, -r * 0.45, r * 0.17)
    dot(c, r * 0.5, -r * 0.2, r * 0.11)
  } else if (p.form === 'trap') {
    leaves(3, r)
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      c.rotate(0.35)
      c.fillStyle = back
      c.beginPath()
      c.ellipse(r * 0.38, -r * 0.1, r * 0.42, r * 0.78, 0, 0, TAU)
      c.fill()
      c.fillStyle = mid
      c.beginPath()
      c.ellipse(r * 0.3, -r * 0.1, r * 0.27, r * 0.6, 0, 0, TAU)
      c.fill()
      c.strokeStyle = lite
      c.lineWidth = s * 0.03
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.moveTo(r * 0.06, -r * 0.55 + i * r * 0.22)
        c.lineTo(-r * 0.12, -r * 0.6 + i * r * 0.22)
        c.stroke()
      }
      c.restore()
    }
  } else if (p.form === 'cactus') {
    c.fillStyle = back
    c.beginPath()
    c.ellipse(0, r * 0.1, r * 0.5, r * 0.8, 0, 0, TAU)
    c.fill()
    c.fillStyle = mid
    c.beginPath()
    c.ellipse(-r * 0.12, 0, r * 0.28, r * 0.66, 0, 0, TAU)
    c.fill()
    c.strokeStyle = lite
    c.lineWidth = s * 0.028
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      const x = Math.cos(a) * r * 0.5
      const y = r * 0.1 + Math.sin(a) * r * 0.8
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x * 1.35, r * 0.1 + (y - r * 0.1) * 1.18)
      c.stroke()
    }
    c.fillStyle = lite
    c.translate(0, -r * 0.62)
    ring(5, r * 0.32, r * 0.11, lite)
  } else {
    // vine, fern, reed: stems with leaves
    const stems = p.form === 'reed' ? 3 + v(2, 3) : p.form === 'fern' ? 3 : 1
    for (let i = 0; i < stems; i++) {
      c.save()
      c.translate(0, r * 0.9)
      c.rotate((i - (stems - 1) / 2) * (p.form === 'reed' ? 0.3 : 0.62))
      const len = r * (1.75 - Math.abs(i - (stems - 1) / 2) * 0.25)
      c.strokeStyle = back
      c.lineWidth = s * (p.form === 'reed' ? 0.075 : 0.05)
      c.beginPath()
      c.moveTo(0, 0)
      if (p.form === 'vine') c.bezierCurveTo(r * 0.9, -len * 0.3, -r * 0.9, -len * 0.65, r * 0.1, -len)
      else c.lineTo(0, -len)
      c.stroke()
      if (p.form === 'reed') {
        c.fillStyle = mid
        c.beginPath()
        c.ellipse(0, -len * 0.86, s * 0.07, s * 0.17, 0, 0, TAU)
        c.fill()
        c.fillStyle = lite
        dot(c, 0, -len, s * 0.035)
      } else {
        const n = p.form === 'fern' ? 5 : 6
        for (let k = 1; k <= n; k++) {
          const y = -(k / (n + 0.4)) * len
          const x = p.form === 'vine' ? Math.sin((k / n) * TAU * 0.95) * r * 0.3 : 0
          for (const side of [-1, 1]) {
            c.save()
            c.translate(x, y)
            c.fillStyle = k % 2 ? mid : back
            petal(c, side * 1.05, r * (0.5 - k * 0.045), r * 0.1)
            c.restore()
          }
        }
        c.fillStyle = lite
        dot(c, p.form === 'vine' ? r * 0.1 : 0, -len, s * 0.05)
      }
      c.restore()
    }
  }
  c.restore()
}
/** The same, as a picture to stamp. */
const plantStamp = (p: Plant, s: number): HTMLCanvasElement =>
  stamp(`p${p.id}:${s}`, s * 3, (c, w) => {
    c.scale(3 / 1.25, 3 / 1.25)
    c.translate(w / (6 / 1.25), w / (6 / 1.25))
    paintPlant(c, p, s)
  })

const HUES: Record<string, number> = { drifter: 218, chaser: 344, swarm: 318, dasher: 18, shooter: 268, splitter: 168, brute: 236, boss: 350 }
function paintEnemy(c: Ctx, k: Enemy['k'], r: number): void {
  const h = HUES[k]
  const body = tone(h, 58, 1, 34)
  const dark = tone(h, 30, 1, 36)
  const eye = tone(h, 92, 1, 60)
  c.fillStyle = dark
  if (k === 'drifter') {
    // a jellyfish
    c.beginPath()
    c.arc(0, -r * 0.1, r * 0.95, Math.PI, TAU)
    c.closePath()
    c.fill()
    c.fillStyle = body
    c.beginPath()
    c.arc(0, -r * 0.15, r * 0.7, Math.PI, TAU)
    c.closePath()
    c.fill()
    c.strokeStyle = body
    c.lineWidth = r * 0.13
    for (const x of [-0.6, -0.2, 0.2, 0.6]) {
      c.beginPath()
      c.moveTo(x * r, 0)
      c.quadraticCurveTo(x * r + r * 0.2, r * 0.45, x * r, r * 0.9)
      c.stroke()
    }
  } else if (k === 'brute' || k === 'boss') {
    for (let i = 0; i < 9; i++) petal(c, (i / 9) * TAU, r * 1.12, r * 0.3)
    c.fillStyle = body
    dot(c, 0, 0, r * 0.78)
    c.fillStyle = dark
    dot(c, 0, 0, r * 0.5)
    c.fillStyle = eye
    dot(c, 0, 0, r * 0.2)
    return
  } else if (k === 'dasher') {
    c.beginPath()
    c.moveTo(r * 1.15, 0)
    c.lineTo(-r * 0.8, r * 0.85)
    c.lineTo(-r * 0.4, 0)
    c.lineTo(-r * 0.8, -r * 0.85)
    c.closePath()
    c.fill()
    c.fillStyle = body
    c.beginPath()
    c.moveTo(r * 0.85, 0)
    c.lineTo(-r * 0.4, r * 0.45)
    c.lineTo(-r * 0.4, -r * 0.45)
    c.closePath()
    c.fill()
  } else {
    const n = k === 'splitter' ? 3 : k === 'shooter' ? 6 : 5
    for (let i = 0; i < n; i++) petal(c, (i / n) * TAU, r * 1.15, r * 0.42)
    c.fillStyle = body
    dot(c, 0, 0, r * 0.72)
  }
  c.fillStyle = eye
  if (k === 'dasher') dot(c, r * 0.15, 0, r * 0.15)
  else {
    dot(c, -r * 0.24, -r * 0.2, r * 0.14)
    dot(c, r * 0.24, -r * 0.2, r * 0.14)
  }
}
const enemyStamp = (e: Enemy, white: boolean): HTMLCanvasElement =>
  stamp(`e${e.k}:${white ? 1 : 0}`, e.r * 7.5, (c, w) => {
    c.translate(w / 2, w / 2)
    c.scale(2.5, 2.5)
    paintEnemy(c, e.k, e.r)
    if (white) {
      c.globalCompositeOperation = 'source-atop'
      c.fillStyle = 'rgb(255 255 255 / .7)'
      c.fillRect(-e.r * 2, -e.r * 2, e.r * 4, e.r * 4)
    }
  })

export type Fit = { scale: number; ox: number; oy: number; cw: number; ch: number }
export function fit(cw: number, ch: number, W: number): Fit {
  const scale = Math.min(cw / W, ch / H)
  return { scale, ox: (cw - W * scale) / 2, oy: ch - H * scale, cw, ch }
}

/** The whole picture. time: seconds, for what sways and twinkles. */
export function draw(ctx: Ctx, g: Game, f: Fit, dpr: number, time: number, still: boolean): void {
  const z = zoneOf(g.setup.stage)
  const hue = g.setup.kind === 'exam' ? 262 : 204 + ((z.zone * 23) % 62) // (always blue to violet)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const sky = stamp(`sky${hue}`, 256, (c) => {
    const s = c.createLinearGradient(0, 0, 0, 256)
    s.addColorStop(0, '#03050e')
    s.addColorStop(0.6, tone(hue, 8, 1, 40))
    s.addColorStop(1, tone(hue, 15, 1, 42))
    c.fillStyle = s
    c.fillRect(0, 0, 256, 256)
  })
  ctx.drawImage(sky, 0, 0, f.cw, f.ch)
  glow(ctx, f.cw * 0.22, f.ch * 0.25, Math.max(f.cw, f.ch) * 0.4, hue + 20, 0.09, 50)
  glow(ctx, f.cw * 0.85, f.ch * 0.5, Math.max(f.cw, f.ch) * 0.35, hue - 30, 0.08, 50)
  ctx.fillStyle = '#dfe7ff'
  for (let i = 0; i < 70; i++) {
    const x = (i * 397.3) % f.cw
    const y = (i * 211.7 + time * (4 + (i % 5) * 3)) % f.ch
    ctx.globalAlpha = 0.18 + 0.4 * ((i * 7) % 10) * 0.1
    ctx.fillRect(x, y, i % 9 ? 1.2 : 2, i % 9 ? 1.2 : 2)
  }
  ctx.globalAlpha = 1

  const shake = still ? 0 : g.shake * 11
  ctx.setTransform(dpr * f.scale, 0, 0, dpr * f.scale, dpr * (f.ox + Math.sin(time * 71) * shake), dpr * (f.oy + Math.cos(time * 83) * shake))
  // The planet, along the bottom of the whole screen
  const wide = Math.max(g.W, f.cw / f.scale)
  const R = wide * 1.7
  const py = H - 58 + R
  glow(ctx, g.W / 2, H + 40, wide * 0.75, hue + 10, g.planet.hurt > 0 ? 0.5 : 0.3, g.planet.hurt > 0 ? 80 : 62)
  ctx.fillStyle = tone(hue + 6, 17, 1, 44)
  ctx.beginPath()
  ctx.arc(g.W / 2, py, R, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = g.planet.hurt > 0 ? 'rgb(255 190 180 / .95)' : tone(hue + 6, 74, 0.75)
  ctx.lineWidth = 2.5
  ctx.stroke()

  for (const o of g.things) {
    const a = Math.min(1, o.left * 3, o.age * 6)
    if (o.k === 'fire') glow(ctx, o.x, o.y, o.r * 1.5, o.hue, 0.5 * Math.min(1, o.left * 1.2))
    else if (o.k === 'pool') {
      glow(ctx, o.x, o.y, o.r * 1.25, o.hue, 0.45 * a, 40)
      ctx.strokeStyle = tone(o.hue, 60, 0.4 * a)
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(o.x, o.y, o.r * (0.94 + 0.04 * Math.sin(time * 3)), 0, TAU)
      ctx.stroke()
    } else if (o.k === 'pod') {
      const s = 9 + Math.sin(time * 6 + o.x) * 1.3 + (o.n >= 2 ? 6 : 0)
      glow(ctx, o.x, o.y, 24, o.hue, 0.55)
      ctx.fillStyle = tone(o.hue, 62)
      dot(ctx, o.x, o.y, s)
      ctx.fillStyle = tone(o.hue, 86)
      dot(ctx, o.x - 3, o.y - 3, s * 0.35)
    } else if (o.k === 'wall') {
      ctx.strokeStyle = tone(o.hue, 52, a)
      ctx.lineWidth = 5
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (let x = -o.r; x <= o.r; x += 8) ctx.lineTo(o.x + x, o.y + Math.sin(x * 0.09 + time * 2) * 9)
      ctx.stroke()
      ctx.strokeStyle = tone(o.hue, 78, a)
      ctx.lineWidth = 2
      for (let x = -o.r + 6; x < o.r; x += 17) {
        ctx.beginPath()
        ctx.moveTo(o.x + x, o.y)
        ctx.lineTo(o.x + x + 5, o.y - 16)
        ctx.stroke()
      }
    } else if (o.k === 'turret') {
      glow(ctx, o.x, o.y, o.r * 2.2, o.hue, 0.4 * a)
      ctx.globalAlpha = a
      ctx.fillStyle = tone(o.hue, 46)
      ctx.save()
      ctx.translate(o.x, o.y)
      for (let i = 0; i < 5; i++) petal(ctx, (i / 5) * TAU + Math.sin(time + o.x) * 0.2, o.r * 1.2, o.r * 0.34)
      ctx.fillStyle = tone(o.hue, 82)
      dot(ctx, 0, 0, o.r * 0.38)
      ctx.restore()
      ctx.globalAlpha = 1
    } else if (o.k === 'star') {
      const k = Math.min(1, o.age / 0.4)
      glow(ctx, o.x + (1 - k) * 50, o.y - (1 - k) * 190, 20, o.hue, 0.95, 84)
      ctx.strokeStyle = tone(o.hue, 80, 0.3 + k * 0.4)
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(o.x, o.y, o.r * (1.3 - k * 0.5), 0, TAU)
      ctx.stroke()
    } else if (o.k === 'lure') {
      glow(ctx, o.x, o.y, 46 + Math.sin(time * 7) * 8, o.hue, 0.85, 78)
      ctx.fillStyle = tone(o.hue, 84)
      ctx.beginPath()
      ctx.ellipse(o.x, o.y, 9, 13, 0, 0, TAU)
      ctx.fill()
    } else if (o.k === 'wave') {
      ctx.lineCap = 'round'
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = tone(o.hue, 80 - i * 10, 0.75 - i * 0.22)
        ctx.lineWidth = 8 - i * 2
        ctx.beginPath()
        for (let x = 0; x <= g.W; x += 20) ctx.lineTo(x, o.y + i * 13 + Math.sin(x * 0.025 + time * 6 + i) * 8)
        ctx.stroke()
      }
    } else if (o.k === 'hole') {
      glow(ctx, o.x, o.y, 150, o.hue, 0.55, 58)
      ctx.lineWidth = 2
      for (let i = 0; i < 4; i++) {
        const q = 1 - ((time * 0.9 + i / 4) % 1)
        ctx.strokeStyle = tone(o.hue + 20, 80, 0.55 * (1 - q))
        ctx.beginPath()
        ctx.ellipse(o.x, o.y, 24 + q * 150, 14 + q * 88, time * 1.4, 0, TAU)
        ctx.stroke()
      }
      ctx.fillStyle = '#02030a'
      dot(ctx, o.x, o.y, 24)
      ctx.strokeStyle = tone(o.hue + 20, 88)
      ctx.beginPath()
      ctx.arc(o.x, o.y, 25, 0, TAU)
      ctx.stroke()
    }
  }
  for (const m of g.motes) glow(ctx, m.x, m.y, 9, 48, 0.95, 80)

  for (const e of g.enemies) {
    const img = enemyStamp(e, e.hurt > 0.05)
    const s = e.r * 3 * (e.k === 'boss' ? 1 + Math.sin(time * 2) * 0.03 : 1)
    if (e.k === 'boss' || e.k === 'brute') glow(ctx, e.x, e.y, e.r * 2.1, HUES[e.k], 0.35)
    ctx.save()
    ctx.translate(e.x, e.y)
    ctx.rotate(e.k === 'dasher' ? (e.wind ? Math.atan2(g.ship.y - e.y, g.ship.x - e.x) : Math.atan2(e.vy, e.vx)) : e.k === 'boss' ? time * 0.3 : Math.sin(time * 2 + e.id) * 0.16)
    ctx.drawImage(img, -s / 2, -s / 2, s, s)
    ctx.restore()
    if (e.freeze > 0) {
      ctx.fillStyle = 'rgb(190 225 255 / .42)'
      ctx.strokeStyle = 'rgb(225 242 255 / .85)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      for (let i = 0; i < 6; i++) ctx.lineTo(e.x + Math.cos((i / 6) * TAU) * (e.r + 6), e.y + Math.sin((i / 6) * TAU) * (e.r + 6))
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else if (e.poison > 0) glow(ctx, e.x, e.y, e.r * 1.5, 110, 0.38)
    if (e.wind) {
      // about to rush: where it will go
      const a = Math.atan2(g.ship.y - e.y, g.ship.x - e.x)
      ctx.strokeStyle = `rgb(255 200 185 / ${0.25 + e.wind * 0.5})`
      ctx.lineWidth = e.k === 'boss' ? 5 : 2.5
      ctx.setLineDash([9, 9])
      ctx.beginPath()
      ctx.moveTo(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r)
      ctx.lineTo(e.x + Math.cos(a) * (e.r + 230 * e.wind), e.y + Math.sin(a) * (e.r + 230 * e.wind))
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (e.k === 'brute' && e.hp < e.max) {
      ctx.fillStyle = 'rgb(255 255 255 / .16)'
      ctx.fillRect(e.x - 22, e.y - e.r - 13, 44, 4)
      ctx.fillStyle = tone(HUES.brute, 82)
      ctx.fillRect(e.x - 22, e.y - e.r - 13, 44 * Math.max(0, e.hp / e.max), 4)
    }
  }

  for (const b of g.shots) {
    const a = Math.atan2(b.vy, b.vx)
    if (b.k === 'bomb') {
      glow(ctx, b.x, b.y, 38, b.hue, 0.8)
      ctx.fillStyle = tone(b.hue, 70)
      dot(ctx, b.x, b.y, 13)
    } else if (b.k === 'dart' || b.k === 'needle' || b.k === 'ice') {
      const l = b.k === 'needle' ? 34 : 13
      ctx.strokeStyle = tone(b.hue, 80, Math.min(1, b.left * 5))
      ctx.lineWidth = b.k === 'needle' ? 5 : 3.6
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(b.x, b.y)
      ctx.lineTo(b.x - Math.cos(a) * l, b.y - Math.sin(a) * l)
      ctx.stroke()
    } else if (b.k === 'leaf') {
      ctx.save()
      ctx.translate(b.x, b.y)
      ctx.rotate(time * 15)
      ctx.fillStyle = tone(b.hue, 74)
      petal(ctx, 0, b.r * 1.5, b.r * 0.5)
      petal(ctx, Math.PI, b.r * 1.5, b.r * 0.5)
      ctx.restore()
    } else {
      glow(ctx, b.x, b.y, b.r * 2.2, b.hue, 0.7)
      ctx.fillStyle = tone(b.hue, 84)
      dot(ctx, b.x, b.y, b.k === 'bee' ? 4 : b.r * 0.72)
    }
  }
  for (const b of g.bullets) {
    glow(ctx, b.x, b.y, b.r * 2.6, 8, 0.75)
    ctx.fillStyle = '#ffe3da'
    dot(ctx, b.x, b.y, b.r * 0.75)
  }

  // Your ship and its plants
  const s = g.ship
  if (g.over?.why !== 'ship') {
    g.team.forEach((t, i) => {
      if (t.p.attack === 'aura') glow(ctx, s.x, s.y, t.p.r! * (1 + 0.09 * (t.lv - 1)) * (1.05 + Math.sin(time * 5) * 0.05), t.p.hue, 0.34)
      if (t.p.attack === 'orbit') {
        const n = t.p.n! + (t.p.n! > 2 ? Math.floor(t.lv / 2) : 0)
        for (let k = 0; k < n; k++) {
          const x = s.x + Math.cos(t.ang + (k / n) * TAU) * t.p.r!
          const y = s.y + Math.sin(t.ang + (k / n) * TAU) * t.p.r!
          const q = t.p.n === 2 ? 15 : 8
          glow(ctx, x, y, q * 2.1, t.p.hue, 0.6)
          ctx.fillStyle = tone(t.p.hue, 76)
          dot(ctx, x, y, q)
        }
      }
      if (t.p.attack === 'shield' && t.ready) {
        ctx.strokeStyle = tone(t.p.hue, 84, 0.75)
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(s.x, s.y, 47, 0, TAU)
        ctx.stroke()
      }
      const at = seat(g, i)
      glow(ctx, at.x, at.y, 19, t.p.hue, 0.5)
      ctx.drawImage(plantStamp(t.p, 24), at.x - 15, at.y - 15, 30, 30)
    })
    if (s.inv <= 0 || Math.floor(time * 12) % 2) {
      glow(ctx, s.x, s.y, 34, 215, 0.55)
      ctx.save()
      ctx.translate(s.x, s.y)
      ctx.rotate(s.face)
      ctx.fillStyle = '#eaf0ff'
      ctx.beginPath()
      ctx.moveTo(15, 0)
      ctx.quadraticCurveTo(-2, 5, -10, 11)
      ctx.lineTo(-5, 0)
      ctx.lineTo(-10, -11)
      ctx.quadraticCurveTo(-2, -5, 15, 0)
      ctx.fill()
      ctx.fillStyle = '#6f8fd8'
      dot(ctx, 2, 0, 2.8)
      ctx.restore()
    }
  }

  for (const x of g.fx) {
    if (x.left <= 0) continue
    const k = Math.min(1, x.age / (x.age + x.left))
    if (x.k === 'ring' || x.k === 'burst') {
      const r = x.r * (0.35 + 0.65 * Math.sqrt(k))
      if (x.k === 'burst') glow(ctx, x.x, x.y, r * 1.35, x.hue, 0.75 * (1 - k), 78)
      ctx.strokeStyle = tone(x.hue, 82, 0.85 * (1 - k))
      ctx.lineWidth = x.k === 'ring' ? 5 * (1 - k) + 1 : 2.5
      ctx.beginPath()
      ctx.arc(x.x, x.y, r, 0, TAU)
      ctx.stroke()
    } else if (x.k === 'spark') {
      glow(ctx, x.x, x.y, x.r * (0.8 + k), x.hue, 0.7 * (1 - k), 82)
      ctx.fillStyle = tone(x.hue, 86, 1 - k)
      for (let i = 0; i < 5; i++) dot(ctx, x.x + Math.cos(i * 1.26 + x.x) * x.r * (0.4 + k), x.y + Math.sin(i * 1.26 + x.x) * x.r * (0.4 + k), 2 * (1 - k) + 0.4)
    } else if (x.k === 'bolt' && x.pts) {
      ctx.strokeStyle = tone(x.hue, 86, 1 - k)
      ctx.lineWidth = 2.6
      ctx.beginPath()
      for (let i = 0; i < x.pts.length; i += 2) {
        if (i) ctx.lineTo((x.pts[i] + x.pts[i - 2]) / 2 + Math.sin(time * 90 + i) * 9, (x.pts[i + 1] + x.pts[i - 1]) / 2 + Math.cos(time * 80 + i) * 9)
        ctx.lineTo(x.pts[i], x.pts[i + 1])
      }
      ctx.stroke()
    } else if (x.k === 'beam' && x.pts) {
      ctx.lineCap = 'round'
      for (const [w, a, l] of [[3.2, 0.22, 66], [1.6, 0.5, 76], [0.6, 0.95, 92]] as const) {
        ctx.strokeStyle = tone(x.hue, l, a)
        ctx.lineWidth = x.r * w
        ctx.beginPath()
        ctx.moveTo(x.x, x.y)
        ctx.lineTo(x.pts[0], x.pts[1])
        ctx.stroke()
      }
    } else if (x.k === 'arc') {
      ctx.strokeStyle = tone(x.hue, 78, 1 - k)
      ctx.lineWidth = 9 * (1 - k) + 2
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(x.x, x.y, x.r * 0.88, x.a! - 1.25 + k * 0.6, x.a! + 1.25 * Math.min(1, k * 2.5))
      ctx.stroke()
    } else if (x.k === 'dark') {
      ctx.fillStyle = `rgb(3 3 14 / ${0.65 * (1 - k)})`
      ctx.fillRect(-wide, -200, wide * 3, H + 400)
      ctx.strokeStyle = tone(x.hue, 86, 1 - k)
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(g.W / 2, 190, 54, 0, TAU)
      ctx.stroke()
    }
  }

  // On top: hearts, the planet, light, time, the boss
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const left = Math.max(14, f.ox + 14)
  const right = Math.min(f.cw - 14, f.ox + g.W * f.scale - 14)
  const top = 18 + safeTop
  ctx.textBaseline = 'middle'
  for (let i = 0; i < s.max; i++) {
    ctx.fillStyle = i < s.hearts ? '#f3b7bf' : 'rgb(255 255 255 / .17)'
    const x = left + 8 + i * (s.max > 5 ? 17 : 21)
    ctx.beginPath()
    ctx.moveTo(x, top + 7)
    ctx.bezierCurveTo(x - 13, top - 3, x - 6, top - 11, x, top - 4)
    ctx.bezierCurveTo(x + 6, top - 11, x + 13, top - 3, x, top + 7)
    ctx.fill()
  }
  const bar = (x: number, y: number, w: number, k: number, color: string, h = 5): void => {
    ctx.fillStyle = 'rgb(255 255 255 / .14)'
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, h / 2)
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, Math.max(h, w * Math.max(0, Math.min(1, k))), h, h / 2)
    ctx.fill()
  }
  bar(left, top + 18, 118, g.planet.hp / g.planet.max, g.planet.hp < 30 ? '#f0a79c' : tone(hue + 6, 76))
  bar(left, f.ch - 12 - safeBottom, right - left, g.xp / g.need, '#ead9a4', 4)
  ctx.font = '600 15px "Instrument Sans Variable", system-ui, sans-serif'
  ctx.fillStyle = '#eef1fb'
  ctx.textAlign = 'center'
  const t = Math.max(0, Math.ceil(RUN_SECS - g.t))
  ctx.fillText(g.boss ? g.setup.boss!.name : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, f.ox + (g.W * f.scale) / 2, top, (right - left) * 0.36)
  if (g.boss) {
    const half = Math.min(110, (right - left) / 2 - 128) // (clear of the planet's bar on a phone)
    bar(f.ox + (g.W * f.scale) / 2 - half, top + 17, half * 2, g.boss.hp / g.boss.max, '#eab0c0', 7)
  }
}
let safeTop = 0
let safeBottom = 0
/** The phone's notch and gesture bar, kept clear. */
export function setSafe(top: number, bottom: number): void {
  safeTop = top
  safeBottom = bottom
}

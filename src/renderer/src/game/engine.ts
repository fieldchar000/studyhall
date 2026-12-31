// One run of the garden game, as numbers: your ship, your plants' attacks, enemies, and what happens when they meet.
// No drawing and no clock in here (game/draw.ts and game/GardenRun.tsx have those), so tests can play it by themselves.
// The field is 800 tall and as wide as the screen's shape; the planet is along the bottom.

import { PLANT, type Attack, type Element, type Plant, type RunSetup } from '@shared/garden'

export const H = 800
export const RUN_SECS = 120
const TAU = Math.PI * 2

export type EnemyKind = 'drifter' | 'chaser' | 'swarm' | 'dasher' | 'shooter' | 'splitter' | 'brute' | 'boss'
export type Enemy = {
  id: number
  k: EnemyKind
  x: number
  y: number
  vx: number
  vy: number
  r: number
  hp: number
  max: number
  speed: number
  t: number
  /** seconds left of each */
  slow: number
  freeze: number
  poison: number
  pdmg: number
  hurt: number
  touch: Record<string, number>
  dead: boolean
  wind?: number
}
export type Shot = { x: number; y: number; vx: number; vy: number; r: number; dmg: number; el: Element; left: number; pierce: number; hit: Set<number>; hue: number; k: 'dart' | 'drop' | 'bee' | 'pebble' | 'leaf' | 'needle' | 'bomb' | 'ice'; n: number; spin: number; age: number; blast?: number }
export type Thing = { k: 'pod' | 'fire' | 'pool' | 'wall' | 'turret' | 'lure' | 'hole' | 'wave' | 'star'; x: number; y: number; r: number; dmg: number; el: Element; left: number; age: number; hue: number; cd: number; n: number }
export type Bullet = { x: number; y: number; vx: number; vy: number; r: number; left: number }
export type Fx = { k: 'ring' | 'burst' | 'bolt' | 'beam' | 'arc' | 'text' | 'dark' | 'spark'; x: number; y: number; r: number; hue: number; age: number; left: number; pts?: number[]; a?: number; text?: string }
export type Option = { id: string; title: string; text: string; plant?: string }
type Fighter = { p: Plant; mult: number; cd: number; lv: number; ang: number; hold: number; tgt: number; ready: boolean }

export type Game = ReturnType<typeof newGame>

/** A small repeatable random (a run with the same seed plays the same). */
const rng = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function newGame(setup: RunSetup, width: number, seed = Date.now()) {
  const W = Math.max(400, Math.min(720, width)) // (a wide window gets edges, not a planet too wide to guard)
  const s = setup.stage
  return {
    W,
    setup,
    rnd: rng(seed),
    t: 0,
    /** enemies get tougher and more with each stage */
    tough: 1 + 0.12 * (s - 1) + 0.0035 * (s - 1) ** 2,
    crowd: 0.66 + Math.min(0.62, (s - 1) * 0.05),
    ship: { x: W / 2, y: H * 0.62, vx: 0, vy: 0, hearts: 4, max: 4, inv: 0, speed: 1, reach: 70, face: -Math.PI / 2 },
    planet: { hp: 100, max: 100, hurt: 0 },
    team: setup.team.filter((x) => PLANT[x.id]).map((x, i): Fighter => ({ p: PLANT[x.id], mult: x.power, cd: 0.4 + i * 0.25, lv: 1, ang: (i / 4) * TAU, hold: 0, tgt: 0, ready: true })),
    enemies: [] as Enemy[],
    shots: [] as Shot[],
    things: [] as Thing[],
    bullets: [] as Bullet[],
    motes: [] as { x: number; y: number; n: number; age: number }[],
    fx: [] as Fx[],
    level: 1,
    xp: 0,
    need: 5,
    choice: null as Option[] | null,
    kills: 0,
    nextId: 1,
    spawn: 1,
    wave: 2, // (something to shoot at straight away)
    boss: null as Enemy | null,
    bossDone: !setup.boss,
    revived: false,
    shake: 0,
    over: null as null | { won: boolean; why: 'time' | 'boss' | 'ship' | 'planet' },
    /** what just happened, for sounds and small vibrations (emptied by the screen) */
    news: [] as ('hit' | 'kill' | 'hurt' | 'level' | 'boom' | 'freeze' | 'win' | 'lose' | 'mote')[]
  }
}

const dist2 = (a: { x: number; y: number }, b: { x: number; y: number }): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const alive = (g: Game): Enemy[] => g.enemies.filter((e) => !e.dead && e.y > -30)
function near(g: Game, from: { x: number; y: number }, max = 1e9, not?: Set<number>): Enemy | null {
  let best: Enemy | null = null
  let d = max * max
  for (const e of g.enemies) {
    if (e.dead || e.y < -20 || not?.has(e.id)) continue
    const k = dist2(from, e)
    if (k < d) {
      d = k
      best = e
    }
  }
  return best
}
const fx = (g: Game, f: Omit<Fx, 'age'>): void => {
  if (g.fx.length < 160) g.fx.push({ ...f, age: 0 })
}

// ---------- Hurting ----------

/** One hit, with what the elements do to each other. */
function hit(g: Game, e: Enemy, dmg: number, el: Element, chain = 0): void {
  if (e.dead) return
  let d = dmg
  const big = e.k === 'boss' || e.k === 'brute'
  if (el === 'blast' && e.freeze > 0 && chain < 3) {
    // Shatter: frozen, then blasted
    d *= big ? 1.8 : 2.6
    e.freeze = 0
    fx(g, { k: 'burst', x: e.x, y: e.y, r: 34, hue: 200, left: 0.4 })
    for (let i = 0; i < 6 && g.shots.length < 260; i++) {
      const a = (i / 6) * TAU + g.rnd()
      g.shots.push(shot(e.x, e.y, a, 330, dmg * 0.4, 'thorn', 205, 'ice', { left: 0.5, r: 5, hit: new Set([e.id]) }))
    }
  }
  if (el === 'fire' && e.poison > 0 && chain < 2) {
    // Flare: the poison catches
    const f = e.pdmg * e.poison + dmg * 0.5
    e.poison = 0
    fx(g, { k: 'ring', x: e.x, y: e.y, r: 58, hue: 28, left: 0.35 })
    for (const o of g.enemies) if (!o.dead && dist2(o, e) < 62 * 62) hit(g, o, f, 'blast', chain + 2)
  }
  if (el === 'frost') e.slow = Math.max(e.slow, 1.6)
  if (el === 'poison') {
    e.poison = Math.max(e.poison, 3)
    e.pdmg = Math.max(e.pdmg, dmg * 0.55)
  }
  e.hp -= d
  e.hurt = 0.12
  if (e.hp <= 0) kill(g, e)
}
function kill(g: Game, e: Enemy): void {
  if (e.dead) return
  e.dead = true
  g.kills++
  g.news.push('kill')
  const n = e.k === 'boss' ? 12 : e.k === 'brute' ? 4 : 1
  for (let i = 0; i < n; i++) g.motes.push({ x: e.x + (n > 1 ? (g.rnd() - 0.5) * 60 : 0), y: e.y + (n > 1 ? (g.rnd() - 0.5) * 60 : 0), n: 1, age: 0 })
  fx(g, { k: 'spark', x: e.x, y: e.y, r: e.r * 1.6, hue: e.k === 'boss' ? 45 : 225, left: 0.35 })
  if (e.k === 'splitter') for (let i = 0; i < 3; i++) add(g, 'swarm', e.x + (i - 1) * 16, e.y + g.rnd() * 10)
  if (e === g.boss) {
    g.boss = null
    g.bossDone = true
    g.bullets = []
    g.shake = 0.7
    g.news.push('boom')
  }
}
function blast(g: Game, x: number, y: number, r: number, dmg: number, hue: number, el: Element = 'blast'): void {
  fx(g, { k: 'burst', x, y, r, hue, left: 0.42 })
  g.news.push('boom')
  for (const e of g.enemies) if (!e.dead && dist2(e, { x, y }) < (r + e.r) ** 2) hit(g, e, dmg, el)
}
function hurtShip(g: Game): void {
  const s = g.ship
  if (s.inv > 0 || g.over) return
  const cap = g.team.find((f) => f.p.attack === 'shield' && f.ready)
  if (cap) {
    cap.ready = false
    cap.cd = cap.p.every / rate(g, cap)
    s.inv = 1
    fx(g, { k: 'ring', x: s.x, y: s.y, r: 60, hue: cap.p.hue, left: 0.4 })
    return
  }
  s.hearts--
  s.inv = 1.5
  g.shake = 0.35
  g.news.push('hurt')
  for (const e of g.enemies) if (e.k !== 'boss' && dist2(e, s) < 110 * 110) push(e, s, 90)
  if (s.hearts > 0) return
  const ph = g.team.find((f) => f.p.attack === 'revive')
  if (ph && !g.revived) {
    g.revived = true
    s.hearts = 2
    s.inv = 3
    blast(g, s.x, s.y, 230, 90 * ph.mult * grown(ph), 18, 'fire')
    return
  }
  g.over = { won: false, why: 'ship' }
  g.news.push('lose')
}
function hurtPlanet(g: Game, n: number): void {
  g.planet.hp = Math.max(0, g.planet.hp - n)
  g.planet.hurt = 0.4
  g.news.push('hurt')
  if (g.planet.hp <= 0 && !g.over) {
    g.over = { won: false, why: 'planet' }
    g.news.push('lose')
  }
}
function push(e: Enemy, from: { x: number; y: number }, by: number): void {
  if (e.k === 'boss') return
  const a = Math.atan2(e.y - from.y, e.x - from.x)
  const k = e.k === 'brute' ? 0.35 : 1
  e.x += Math.cos(a) * by * k
  e.y += Math.sin(a) * by * k
}

// ---------- Your plants ----------

const grown = (f: Fighter): number => 1 + 0.38 * (f.lv - 1)
const rate = (g: Game, f: Fighter): number => (1 + 0.07 * (f.lv - 1)) * (f.p.attack !== 'boost' ? g.team.reduce((k, b) => (b.p.attack === 'boost' ? k * (1.33 + 0.08 * (b.lv - 1) + 0.004 * (b.mult - 1) * 10) : k), 1) : 1)
function shot(x: number, y: number, a: number, v: number, dmg: number, el: Element, hue: number, k: Shot['k'], o: Partial<Shot> = {}): Shot {
  return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 6, dmg, el, left: 1.6, pierce: 0, hit: new Set(), hue, k, n: 0, spin: 0, age: 0, ...o }
}
/** Where a plant floats beside the ship. */
export const seat = (g: Game, i: number): { x: number; y: number } => {
  const a = g.t * 0.9 + (i / Math.max(1, g.team.length)) * TAU
  return { x: g.ship.x + Math.cos(a) * 31, y: g.ship.y + Math.sin(a) * 31 }
}

/** One attack. false: nothing to attack yet (it tries again shortly). */
function attack(g: Game, f: Fighter, i: number, as: Plant = f.p): boolean {
  const p = as
  const at = seat(g, i)
  const dmg = p.dmg * f.mult * grown(f)
  const big = 1 + 0.09 * (f.lv - 1)
  const s = g.ship
  const tgt = near(g, s, 560)
  const aim = (e: Enemy): number => {
    // a little ahead of where it's going
    const d = Math.sqrt(dist2(at, e)) / 520
    return Math.atan2(e.y + e.vy * d - at.y, e.x + e.vx * d - at.x)
  }
  const go: Record<Attack, () => boolean> = {
    shoot: () => {
      if (p.n === -2) {
        if (!alive(g).length) return false
        for (const a of [-Math.PI / 2, Math.PI / 2]) for (const off of [-7, 7]) g.shots.push(shot(at.x + off, at.y, a, 560, dmg, p.el, p.hue, 'dart', { pierce: 1 }))
        return true
      }
      if (!tgt) return false
      const a = aim(tgt)
      if (p.id === 'splitseed') g.shots.push(shot(at.x, at.y, a, 430, dmg, p.el, p.hue, 'drop', { n: 6, r: 8 }))
      else if (p.pierce) g.shots.push(shot(at.x, at.y, a, 900, dmg, p.el, p.hue, 'needle', { pierce: 99, r: 8, left: 1.4 }))
      else {
        const n = p.n ?? 1
        for (let k = 0; k < n; k++) g.shots.push(shot(at.x, at.y, a + (n > 1 ? (k - (n - 1) / 2) * 0.17 : 0), 540, dmg, p.el, p.hue, 'dart', { left: p.secs ?? 1.4 }))
      }
      return true
    },
    homing: () => {
      const es = alive(g)
      if (!es.length) return false
      for (let k = 0; k < (p.n ?? 1); k++) g.shots.push(shot(at.x, at.y, g.rnd() * TAU, 240, dmg, p.el, p.hue, (p.n ?? 1) > 1 ? 'bee' : 'drop', { left: 3.2, n: es[Math.floor(g.rnd() * es.length)].id, spin: 5 }))
      return true
    },
    aura: () => {
      for (const e of g.enemies) if (!e.dead && dist2(e, s) < (p.r! * big + e.r) ** 2) hit(g, e, dmg, p.el)
      return true
    },
    orbit: () => true, // (every step, below)
    shield: () => true,
    boost: () => true,
    spore: () => {
      for (let k = 0; k < (p.n ?? 1); k++) if (g.things.filter((x) => x.k === 'pod').length < 26) g.things.push({ k: 'pod', x: clampX(g, s.x + (g.rnd() - 0.5) * 130 * (p.n! - 0.6)), y: s.y + (g.rnd() - 0.6) * 90 * (p.n! - 0.6), r: p.r! * big, dmg, el: p.el, left: 9, age: 0, hue: p.hue, cd: 0, n: p.id === 'sporepod' ? 1 : 0 })
      return true
    },
    trail: () => {
      g.things.push({ k: 'fire', x: at.x, y: at.y, r: p.r! * big, dmg, el: 'fire', left: p.secs!, age: 0, hue: p.hue, cd: 0, n: 0 })
      return true
    },
    revive: () => go.trail(),
    bounce: () => {
      if (!tgt) return false
      g.shots.push(shot(at.x, at.y, aim(tgt), 480, dmg, p.el, p.hue, 'pebble', { n: p.n! + Math.floor(f.lv / 2), r: 7, left: 2.2 }))
      return true
    },
    arc: () => {
      const e = near(g, s, p.r! * big + 30)
      if (!e) return false
      const a = Math.atan2(e.y - s.y, e.x - s.x)
      fx(g, { k: 'arc', x: s.x, y: s.y, r: p.r! * big, hue: p.hue, left: 0.24, a })
      for (const o of g.enemies) {
        if (o.dead || dist2(o, s) > (p.r! * big + o.r) ** 2) continue
        const d = Math.abs(((Math.atan2(o.y - s.y, o.x - s.x) - a + Math.PI * 3) % TAU) - Math.PI)
        if (d < 1.25) {
          hit(g, o, dmg, p.el)
          push(o, s, 14)
        }
      }
      return true
    },
    boomerang: () => {
      if (!tgt) return false
      g.shots.push(shot(at.x, at.y, aim(tgt), 470, dmg, p.el, p.hue, 'leaf', { pierce: 99, r: 11 * big, left: 1.5, spin: 1 }))
      return true
    },
    turret: () => {
      for (let k = 0; k < p.n!; k++) {
        const a = g.rnd() * TAU
        g.things.push({ k: 'turret', x: clampX(g, p.n! > 1 ? ((k + 0.5 + (g.rnd() - 0.5) * 0.5) / p.n!) * g.W : s.x + Math.cos(a) * 50), y: p.n! > 1 ? H * (0.35 + g.rnd() * 0.35) : Math.min(H - 130, s.y + Math.sin(a) * 50), r: p.n! > 1 ? 22 : 14, dmg, el: p.el, left: p.secs!, age: 0, hue: p.hue, cd: 0.3, n: p.n! })
      }
      return true
    },
    wall: () => {
      g.things.push({ k: 'wall', x: clampX(g, s.x), y: H - 135, r: 135 * big, dmg, el: p.el, left: p.secs!, age: 0, hue: p.hue, cd: 0, n: 0 })
      return true
    },
    chain: () => {
      let e = tgt && dist2(tgt, s) < 330 * 330 ? tgt : null
      if (!e) return false
      const pts = [at.x, at.y]
      const seen = new Set<number>()
      const venom = alive(g).some((o) => o.poison > 0 && dist2(o, e!) < 200 * 200)
      for (let k = 0; e && k < p.n! + Math.floor(f.lv / 2); k++) {
        seen.add(e.id)
        pts.push(e.x, e.y)
        const here: Enemy = e
        // Spread: lightning carries poison along
        if (venom || p.id === 'thunderroot') {
          here.poison = Math.max(here.poison, 3)
          here.pdmg = Math.max(here.pdmg, dmg * 0.3)
        }
        hit(g, here, dmg * Math.pow(0.93, k), 'shock')
        e = near(g, here, 165, seen)
      }
      fx(g, { k: 'bolt', x: at.x, y: at.y, r: 0, hue: p.hue, left: 0.2, pts })
      return true
    },
    beam: () => {
      if (!tgt || dist2(tgt, s) > 380 * 380) return false
      f.hold = p.secs!
      f.tgt = tgt.id
      return true
    },
    lance: () => {
      if (!tgt) return false
      f.hold = p.secs!
      f.ang = Math.atan2(tgt.y - s.y, tgt.x - s.x) - 0.9
      return true
    },
    push: () => {
      const r = p.r! * big
      if (!near(g, s, r)) return false
      fx(g, { k: 'ring', x: s.x, y: s.y, r, hue: p.hue, left: 0.4 })
      for (const e of g.enemies) {
        if (e.dead || dist2(e, s) > r * r) continue
        hit(g, e, dmg, p.el)
        push(e, s, 85)
      }
      return true
    },
    rain: () => {
      const es = alive(g)
      if (!es.length) return false
      for (let k = 0; k < p.n! + Math.floor(f.lv / 2); k++) {
        const e = es[Math.floor(g.rnd() * es.length)]
        g.things.push({ k: 'star', x: e.x + e.vx * 0.4, y: e.y + e.vy * 0.4, r: p.r! * big, dmg, el: p.el, left: 0.4, age: 0, hue: p.hue, cd: 0, n: 0 })
      }
      return true
    },
    pool: () => {
      if (!tgt) return false
      g.things.push({ k: 'pool', x: tgt.x, y: tgt.y, r: p.r! * big, dmg, el: p.el, left: p.secs!, age: 0, hue: p.hue, cd: 0, n: 0 })
      return true
    },
    heal: () => {
      g.planet.hp = Math.min(g.planet.max, g.planet.hp + 5 * f.mult + 1.5 * (f.lv - 1))
      f.tgt++
      if (f.tgt % 8 === 0 && s.hearts < s.max) s.hearts++
      fx(g, { k: 'ring', x: at.x, y: at.y, r: 30, hue: p.hue, left: 0.5 })
      return true
    },
    echo: () => {
      const first = g.team.find((x) => x !== f && !['echo', 'boost', 'shield', 'revive', 'orbit'].includes(x.p.attack))
      if (!first) return false
      f.cd = -1
      const ok = attack(g, { ...f, mult: f.mult * 1.1, p: f.p } as Fighter, i, first.p)
      if (['beam', 'lance'].includes(first.p.attack) && ok) f.hold = first.p.secs!
      f.cd = Math.max(0.5, first.p.every)
      return ok
    },
    decoy: () => {
      const a = tgt ? Math.atan2(tgt.y - s.y, tgt.x - s.x) : -Math.PI / 2
      g.things.push({ k: 'lure', x: clampX(g, s.x + Math.cos(a) * 95), y: Math.max(60, Math.min(H - 150, s.y + Math.sin(a) * 95)), r: p.r! * big, dmg, el: p.el, left: p.secs!, age: 0, hue: p.hue, cd: 0, n: 0 })
      return true
    },
    nova: () => {
      const r = p.r! * big
      if (!near(g, s, r)) return false
      fx(g, { k: 'ring', x: s.x, y: s.y, r, hue: p.hue, left: 0.5 })
      g.news.push('freeze')
      for (const e of g.enemies) {
        if (e.dead || dist2(e, s) > (r + e.r) ** 2) continue
        hit(g, e, dmg, 'frost')
        e.freeze = Math.max(e.freeze, p.secs! * (e.k === 'boss' ? 0.3 : 1))
      }
      return true
    },
    wave: () => {
      g.things.push({ k: 'wave', x: g.W / 2, y: H - 60, r: 26, dmg, el: p.el, left: 1.9, age: 0, hue: p.hue, cd: 0, n: ++g.nextId })
      return true
    },
    swallow: () => {
      const r = p.r! * big + 40
      const es = alive(g).filter((e) => dist2(e, s) < r * r)
      const e = es.sort((a, b) => b.hp - a.hp)[0]
      if (!e) return false
      fx(g, { k: 'ring', x: e.x, y: e.y, r: e.r + 16, hue: p.hue, left: 0.35 })
      if (e.k === 'boss') hit(g, e, dmg * 1.6, 'blast')
      else {
        const o = near(g, s, 600, new Set([e.id]))
        const a = o ? Math.atan2(o.y - s.y, o.x - s.x) : s.face
        const bomb = dmg + Math.min(e.hp, dmg * 2) * 0.6
        kill(g, e)
        g.shots.push(shot(s.x, s.y, a, 380, bomb, 'blast', p.hue, 'bomb', { r: 15, left: 0.9, blast: 120 * big }))
      }
      return true
    },
    execute: () => {
      const es = alive(g)
      if (!es.length) return false
      fx(g, { k: 'dark', x: s.x, y: s.y, r: 900, hue: p.hue, left: 0.9 })
      g.news.push('boom')
      for (const e of es) {
        if (e.k !== 'boss' && e.hp / e.max < 0.35 + 0.03 * f.lv) kill(g, e)
        else hit(g, e, dmg, p.el)
      }
      return true
    },
    hole: () => {
      const es = alive(g)
      if (!es.length) return false
      // where most of them are
      const e = es.map((o) => ({ o, n: es.filter((q) => dist2(o, q) < 150 * 150).length })).sort((a, b) => b.n - a.n)[0].o
      g.things.push({ k: 'hole', x: clampX(g, e.x), y: Math.max(120, Math.min(H - 230, e.y)), r: p.r! * big, dmg, el: p.el, left: p.secs!, age: 0, hue: p.hue, cd: 0, n: 0 })
      return true
    }
  }
  return go[p.attack]()
}
const clampX = (g: Game, x: number): number => Math.max(26, Math.min(g.W - 26, x))

function plants(g: Game, dt: number): void {
  const s = g.ship
  g.team.forEach((f, i) => {
    f.cd -= dt
    const p = f.p
    const dmg = p.dmg * f.mult * grown(f)
    if (p.attack === 'orbit') {
      f.ang += dt * (p.n === 2 ? 1.7 : 3.1) * (1 + 0.05 * (f.lv - 1))
      const n = p.n! + (p.n! > 2 ? Math.floor(f.lv / 2) : 0)
      for (let k = 0; k < n; k++) {
        const a = f.ang + (k / n) * TAU
        const at = { x: s.x + Math.cos(a) * p.r!, y: s.y + Math.sin(a) * p.r! }
        const size = p.n === 2 ? 17 : 10
        for (const e of g.enemies) {
          if (e.dead || (e.touch[p.id] ?? 0) > g.t || dist2(e, at) > (size + e.r) ** 2) continue
          e.touch[p.id] = g.t + 0.38 / rate(g, f)
          hit(g, e, dmg, p.el)
          push(e, s, 9)
        }
      }
      return
    }
    if (p.attack === 'shield') {
      if (f.cd <= 0) f.ready = true
      return
    }
    if (f.hold > 0) {
      // Beams and lances, held for a moment (an echo holds what it copied)
      f.hold -= dt
      const src = p.attack === 'echo' ? g.team.find((x) => x !== f && (x.p.attack === 'beam' || x.p.attack === 'lance'))?.p ?? p : p
      const d = src.dmg * f.mult * grown(f) * (p === src ? 1 : 0.7)
      if (src.attack === 'beam') {
        const e = g.enemies.find((o) => o.id === f.tgt && !o.dead) ?? near(g, s, 380)
        if (e) {
          f.tgt = e.id
          hit(g, e, d * dt, src.el)
          fx(g, { k: 'beam', x: seat(g, i).x, y: seat(g, i).y, r: 5, hue: src.hue, left: 0.02, pts: [e.x, e.y] })
        }
      } else if (src.attack === 'lance') {
        f.ang += dt * 1.35
        const c = Math.cos(f.ang)
        const n = Math.sin(f.ang)
        fx(g, { k: 'beam', x: s.x, y: s.y, r: 15, hue: src.hue, left: 0.02, pts: [s.x + c * 900, s.y + n * 900] })
        for (const e of g.enemies) {
          if (e.dead) continue
          const along = (e.x - s.x) * c + (e.y - s.y) * n
          if (along > 0 && Math.abs((e.x - s.x) * n - (e.y - s.y) * c) < 14 + e.r) hit(g, e, d * dt * 2, src.el)
        }
      }
      return
    }
    if (f.cd > 0 || p.attack === 'boost') return
    const ok = attack(g, f, i)
    if (p.attack === 'echo') f.cd = ok ? f.cd / rate(g, f) : 0.2
    else f.cd = ok ? p.every / rate(g, f) : 0.12
  })
}

function shots(g: Game, dt: number): void {
  for (const b of g.shots) {
    b.age += dt
    b.left -= dt
    if ((b.k === 'drop' || b.k === 'bee') && b.spin) {
      // follows its enemy, or the next one
      const e = g.enemies.find((o) => o.id === b.n && !o.dead) ?? near(g, b, 500)
      if (e) {
        b.n = e.id
        const want = Math.atan2(e.y - b.y, e.x - b.x)
        const a = Math.atan2(b.vy, b.vx)
        const d = ((want - a + Math.PI * 3) % TAU) - Math.PI
        const v = Math.min(430, Math.hypot(b.vx, b.vy) + 300 * dt)
        const na = a + Math.max(-b.spin * dt, Math.min(b.spin * dt, d))
        b.vx = Math.cos(na) * v
        b.vy = Math.sin(na) * v
        b.spin += dt * 6
      }
    } else if (b.k === 'leaf' && b.age > 0.55) {
      if (b.spin === 1) {
        b.spin = 2
        b.hit.clear()
      }
      const a = Math.atan2(g.ship.y - b.y, g.ship.x - b.x)
      b.vx += (Math.cos(a) * 620 - b.vx) * Math.min(1, dt * 6)
      b.vy += (Math.sin(a) * 620 - b.vy) * Math.min(1, dt * 6)
      if (dist2(b, g.ship) < 26 * 26) b.left = 0
    }
    b.x += b.vx * dt
    b.y += b.vy * dt
    if (b.x < -40 || b.x > g.W + 40 || b.y < -60 || b.y > H + 40) {
      if (b.k !== 'leaf') b.left = 0
      continue
    }
    for (const e of g.enemies) {
      if (e.dead || b.hit.has(e.id) || dist2(e, b) > (e.r + b.r) ** 2) continue
      b.hit.add(e.id)
      if (b.blast) {
        b.left = 0
        break
      }
      hit(g, e, b.dmg, b.el)
      if (b.k === 'drop' && !b.spin && b.n) {
        for (let k = 0; k < b.n; k++) g.shots.push(shot(b.x, b.y, (k / b.n) * TAU + 0.3, 380, b.dmg * 0.55, 'thorn', b.hue, 'dart', { left: 0.42, r: 5, hit: new Set([e.id]) }))
        b.left = 0
        break
      }
      if (b.k === 'pebble') {
        b.n--
        const next = b.n > 0 ? near(g, b, 300, b.hit) : null
        if (!next) b.left = 0
        else {
          const a = Math.atan2(next.y - b.y, next.x - b.x)
          b.vx = Math.cos(a) * 520
          b.vy = Math.sin(a) * 520
        }
        break
      }
      if (b.pierce-- <= 0) {
        b.left = 0
        break
      }
    }
    if (b.left <= 0 && b.blast) blast(g, b.x, b.y, b.blast, b.dmg, b.hue)
  }
  g.shots = g.shots.filter((b) => b.left > 0)
}

function things(g: Game, dt: number): void {
  for (const o of [...g.things]) {
    o.age += dt
    o.left -= dt
    o.cd -= dt
    if (o.k === 'pod') {
      if (o.age < 0.25) continue
      const e = near(g, o, 40)
      if (o.n < 2 && ((e && dist2(e, o) < (e.r + 16) ** 2) || o.left <= 0)) o.n += 2 // lit
      if (o.n >= 2) {
        o.left = 0
        blast(g, o.x, o.y, o.r, o.dmg, o.hue)
        // Spore pods set each other off, a beat apart
        if (o.n === 3) for (const q of g.things) if (q !== o && q.k === 'pod' && q.left > 0.12 && dist2(q, o) < (o.r + 60) ** 2) q.left = 0.09
      }
    } else if (o.k === 'fire' || o.k === 'pool' || o.k === 'wall') {
      if (o.cd > 0) continue
      o.cd = o.k === 'fire' ? 0.25 : 0.4
      for (const e of g.enemies) {
        const inside = o.k === 'wall' ? Math.abs(e.x - o.x) < o.r + e.r && Math.abs(e.y - o.y) < 20 + e.r : dist2(e, o) < (o.r + e.r) ** 2
        if (e.dead || !inside) continue
        hit(g, e, o.dmg, o.el)
        if (o.k !== 'fire') e.slow = Math.max(e.slow, 0.7)
        if (o.k === 'wall' && e.k !== 'boss') e.y -= 12
      }
    } else if (o.k === 'turret') {
      if (o.cd > 0) continue
      const e = near(g, o, 420)
      o.cd = e ? (o.n > 1 ? 0.36 : 0.5) : 0.15
      if (e) g.shots.push(shot(o.x, o.y - 8, Math.atan2(e.y - o.y + 8, e.x - o.x), 520, o.dmg, o.el, o.hue, 'dart', { left: 1 }))
    } else if (o.k === 'star') {
      if (o.left <= 0) blast(g, o.x, o.y, o.r, o.dmg, o.hue, o.el)
    } else if (o.k === 'lure') {
      if (o.left <= 0) blast(g, o.x, o.y, o.r, o.dmg, o.hue)
    } else if (o.k === 'wave') {
      o.y -= dt * 430
      for (const e of g.enemies) {
        if (e.dead || (e.touch[`w${o.n}`] ?? 0) || Math.abs(e.y - o.y) > o.r + e.r) continue
        e.touch[`w${o.n}`] = 1
        hit(g, e, o.dmg, o.el)
        if (e.k !== 'boss') e.y -= 60
      }
      for (const b of g.bullets) if (Math.abs(b.y - o.y) < o.r) b.left = 0
    } else if (o.k === 'hole') {
      for (const e of g.enemies) {
        if (e.dead) continue
        const d = Math.sqrt(dist2(e, o)) || 1
        const pull = (e.k === 'boss' ? 14 : e.k === 'brute' ? 190 : 330) * dt * Math.min(1, 0.45 + 200 / d)
        if (d > 14) {
          e.x += ((o.x - e.x) / d) * Math.min(d, pull)
          e.y += ((o.y - e.y) / d) * Math.min(d, pull)
        }
        e.slow = Math.max(e.slow, 0.3)
      }
      for (const b of g.bullets) if (dist2(b, o) < 90 * 90) b.left = 0
      if (o.left <= 0) {
        g.shake = 0.5
        blast(g, o.x, o.y, 170, o.dmg, o.hue)
      }
    }
  }
  g.things = g.things.filter((o) => o.left > 0)
}

// ---------- Enemies ----------

const BASE: Record<EnemyKind, { r: number; hp: number; speed: number }> = {
  drifter: { r: 14, hp: 12, speed: 42 },
  chaser: { r: 13, hp: 10, speed: 68 },
  swarm: { r: 8, hp: 4, speed: 92 },
  dasher: { r: 14, hp: 15, speed: 56 },
  shooter: { r: 15, hp: 16, speed: 48 },
  splitter: { r: 18, hp: 20, speed: 48 },
  brute: { r: 28, hp: 75, speed: 32 },
  boss: { r: 54, hp: 900, speed: 42 }
}
function add(g: Game, k: EnemyKind, x?: number, y?: number): Enemy {
  const b = BASE[k]
  // tougher as the run goes on, too
  const hp = b.hp * g.tough * (k === 'boss' ? 1 : 1 + g.t / 110)
  const side = g.rnd()
  const e: Enemy = {
    id: g.nextId++,
    k,
    x: x ?? (side < 0.7 ? 20 + g.rnd() * (g.W - 40) : side < 0.85 ? -18 : g.W + 18),
    y: y ?? (side < 0.7 ? -24 : g.rnd() * H * 0.4),
    vx: 0,
    vy: 0,
    r: b.r,
    hp,
    max: hp,
    speed: b.speed * (0.9 + g.rnd() * 0.25) * (1 + Math.min(0.35, g.setup.stage * 0.012)),
    t: g.rnd() * 2,
    slow: 0,
    freeze: 0,
    poison: 0,
    pdmg: 0,
    hurt: 0,
    touch: {},
    dead: false
  }
  g.enemies.push(e)
  return e
}
/** Which enemies a stage has: a new kind every couple of stages. */
export function mixFor(stage: number): [EnemyKind, number][] {
  const all: [EnemyKind, number, number][] = [
    ['drifter', 1, 4],
    ['chaser', 1, 4],
    ['swarm', 2, 2.4],
    ['dasher', 3, 1.8],
    ['shooter', 5, 1.5],
    ['splitter', 7, 1.3],
    ['brute', 6, 0.45]
  ]
  return all.filter(([, from]) => stage >= from).map(([k, , w]) => [k, w])
}
function spawning(g: Game, dt: number): void {
  if (g.t > RUN_SECS && !g.boss) return
  g.spawn -= dt
  if (g.spawn <= 0 && g.enemies.length < 130) {
    g.spawn = 1 / ((0.85 + (g.t / RUN_SECS) * 2.1) * g.crowd * (g.boss ? 0.45 : 1))
    const mix = mixFor(g.setup.stage)
    let n = g.rnd() * mix.reduce((a, [, w]) => a + w, 0)
    const k = (mix.find(([, w]) => (n -= w) <= 0) ?? mix[0])[0]
    if (k === 'swarm') {
      const x = 40 + g.rnd() * (g.W - 80)
      for (let i = 0; i < 5; i++) add(g, 'swarm', x + (i - 2) * 18, -20 - g.rnd() * 26)
    } else add(g, k)
  }
  // A rush now and then
  g.wave -= dt
  if (g.wave <= 0 && !g.boss) {
    g.wave = 19
    const n = Math.round((5 + g.t / 14) * g.crowd)
    for (let i = 0; i < n && g.enemies.length < 130; i++) add(g, g.rnd() < 0.5 ? 'chaser' : 'drifter', ((i + 0.5) / n) * g.W, -20 - (i % 3) * 16)
    if (g.t > 50 && g.setup.stage >= 3) add(g, 'brute', g.W * (0.25 + g.rnd() * 0.5), -34)
  }
  if (!g.bossDone && !g.boss && g.t > 55) {
    g.boss = add(g, 'boss', g.W / 2, -60)
    g.boss.hp = g.boss.max = g.boss.max * g.setup.boss!.hp * (g.setup.kind === 'exam' ? 1.7 : 1)
    g.boss.t = 0
    g.shake = 0.3
  }
}
const aimed = (g: Game, e: Enemy, spread: number, n: number, v: number): void => {
  const a = Math.atan2(g.ship.y - e.y, g.ship.x - e.x)
  for (let i = 0; i < n; i++) {
    const k = a + (n > 1 ? (i - (n - 1) / 2) * spread : 0)
    if (g.bullets.length < 150) g.bullets.push({ x: e.x, y: e.y, vx: Math.cos(k) * v, vy: Math.sin(k) * v, r: 6, left: 7 })
  }
}
function enemies(g: Game, dt: number): void {
  const s = g.ship
  const lure = g.things.find((o) => o.k === 'lure')
  for (const e of g.enemies) {
    if (e.dead) continue
    e.hurt = Math.max(0, e.hurt - dt)
    if (e.poison > 0) {
      e.poison -= dt
      e.hp -= e.pdmg * dt
      if (e.hp <= 0) {
        kill(g, e)
        continue
      }
    }
    if (e.freeze > 0) {
      e.freeze -= dt
      e.vx = e.vy = 0
    } else {
      e.t += dt
      e.slow = Math.max(0, e.slow - dt)
      const v = e.speed * (e.slow > 0 ? (e.k === 'boss' ? 0.8 : 0.5) : 1)
      const to = lure && e.k !== 'boss' && dist2(e, lure) < 330 * 330 ? lure : e.k === 'drifter' || e.k === 'brute' ? { x: e.x + Math.sin(e.t * 0.9) * 40, y: H + 60 } : s
      const a = Math.atan2(to.y - e.y, to.x - e.x)
      let tx = Math.cos(a) * v
      let ty = Math.sin(a) * v
      if (e.k === 'dasher') {
        // comes close, holds still a moment, then rushes
        const c = e.t % 3.4
        if (c > 2.2 && c < 2.8) {
          tx = ty = 0
          e.wind = (c - 2.2) / 0.6
        } else if (c >= 2.8) {
          if (e.wind) {
            e.vx = Math.cos(a) * 350
            e.vy = Math.sin(a) * 350
            e.wind = 0
          }
          tx = e.vx
          ty = e.vy
        }
      } else if (e.k === 'shooter') {
        const d = Math.sqrt(dist2(e, s))
        if (d < 250) tx = ty = 0
        if (e.t > 2.6 && e.y > 0) {
          e.t = 0
          aimed(g, e, 0.3, 1, 165)
        }
      } else if (e.k === 'boss') boss(g, e, dt)
      if (e.k !== 'boss') {
        const k = e.k === 'dasher' && Math.hypot(tx, ty) > 300 ? 1 : Math.min(1, dt * 5)
        e.vx += (tx - e.vx) * k
        e.vy += (ty - e.vy) * k
      }
      e.x += e.vx * dt
      e.y += e.vy * dt
      if (e.k !== 'boss') e.x = Math.max(-30, Math.min(g.W + 30, e.x))
    }
    if (dist2(e, s) < (e.r + 10) ** 2 && e.freeze <= 0) hurtShip(g)
    if (e.y > H - 62 + e.r * 0.2 && e.k !== 'boss') {
      // reached the planet
      e.dead = true
      hurtPlanet(g, e.k === 'brute' ? 12 : e.k === 'swarm' ? 1.5 : 4.5)
      fx(g, { k: 'spark', x: e.x, y: H - 64, r: 30, hue: 20, left: 0.4 })
    }
  }
  // Enemies don't pile on one spot (a cheap nudge: neighbours in the list)
  const es = g.enemies
  for (let i = 0; i < es.length; i++)
    for (let j = i + 1; j < Math.min(es.length, i + 9); j++) {
      const a = es[i]
      const b = es[j]
      if (a.k === 'boss' || b.k === 'boss') continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const min = (a.r + b.r) * 0.85
      const d = Math.hypot(dx, dy)
      if (d > min || !d) continue
      const k = ((min - d) / d) * 0.25
      a.x -= dx * k
      a.y -= dy * k
      b.x += dx * k
      b.y += dy * k
    }
  g.enemies = es.filter((e) => !e.dead)
}
/** Bosses: one of four habits, by zone (an exam's boss mixes two). */
function boss(g: Game, e: Enemy, dt: number): void {
  const z = Math.floor((g.setup.stage - 1) / 4) % 4
  const angry = e.hp / e.max < 0.45
  const home = { x: g.W / 2 + Math.sin(e.t * 0.55) * g.W * 0.32, y: 150 + Math.sin(e.t * 0.9) * 34 }
  const beat = (every: number, off = 0): boolean => Math.floor((e.t - off) / every) !== Math.floor((e.t - off - dt) / every) && e.t > 1.6
  const speedy = angry ? 0.72 : 1
  if (z === 1 || g.setup.kind === 'exam') {
    // Charger
    const c = e.t % 7
    if (c > 4.6 && c < 5.7) {
      e.wind = (c - 4.6) / 1.1
      e.vx *= 0.9
      e.vy *= 0.9
      return
    }
    if (c >= 5.7 && c < 6.5) {
      if (e.wind) {
        const a = Math.atan2(Math.min(g.ship.y, H - 190) - e.y, g.ship.x - e.x)
        const v = g.setup.stage < 12 ? 300 : 350 // (the first one is slower)
        e.vx = Math.cos(a) * v
        e.vy = Math.sin(a) * v
        e.wind = 0
      }
      if (e.y > H - 170) e.vy = Math.min(0, e.vy)
      if (e.x < 40 || e.x > g.W - 40) e.vx *= -0.6
      return
    }
  }
  e.vx += ((home.x - e.x) * 1.4 - e.vx) * Math.min(1, dt * 2.4)
  e.vy += ((home.y - e.y) * 1.4 - e.vy) * Math.min(1, dt * 2.4)
  if ((z === 0 || g.setup.kind === 'exam') && beat(3.1 * speedy)) {
    // Rings, with a gap to slip through
    const gap = Math.floor(g.rnd() * 18)
    for (let i = 0; i < 18; i++) if ((i - gap + 18) % 18 > 3) g.bullets.push({ x: e.x, y: e.y, vx: Math.cos((i / 18) * TAU) * 135, vy: Math.sin((i / 18) * TAU) * 135, r: 7, left: 8 })
  }
  if (z === 1 && beat((g.setup.stage < 12 ? 3.6 : 2.8) * speedy)) aimed(g, e, 0.42, 3, 135)
  if (z === 2) {
    // Summoner
    if (beat(4.4 * speedy)) for (let i = 0; i < 6; i++) add(g, 'swarm', e.x + Math.cos((i / 6) * TAU) * 74, e.y + Math.sin((i / 6) * TAU) * 74)
    if (beat(2.3 * speedy, 0.8)) aimed(g, e, 0.24, 2, 175)
  }
  if (z === 3 && beat(0.2 * speedy)) {
    // Spiral
    const a = e.t * 1.5
    for (const o of [0, Math.PI]) g.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a + o) * 130, vy: Math.sin(a + o) * 130, r: 6, left: 8 })
  }
}

// ---------- Growing during a run ----------

function options(g: Game): Option[] {
  const pool: Option[] = g.team
    .filter((f) => f.lv < 6)
    .map((f) => ({ id: `p:${f.p.id}`, plant: f.p.id, title: f.p.name, text: f.p.attack === 'boost' ? 'Speeds the others up more.' : f.p.attack === 'shield' ? 'Grows back sooner.' : f.p.attack === 'heal' ? 'Mends more, sooner.' : 'Hits a lot harder, a bit faster.' }))
  const extra: Option[] = [
    { id: 'heart', title: 'Extra heart', text: 'One more heart, and one mended.' },
    { id: 'speed', title: 'Quicker ship', text: 'Fly 14% faster.' },
    { id: 'reach', title: 'Longer reach', text: 'Pick up light from further away.' },
    { id: 'planet', title: 'Mend the planet', text: 'The planet gets 35 back.' }
  ].filter((o) => (o.id !== 'planet' || g.planet.hp < 75) && (o.id !== 'heart' || g.ship.max < 7) && (o.id !== 'speed' || g.ship.speed < 1.4) && (o.id !== 'reach' || g.ship.reach < 170))
  const out: Option[] = []
  const take = (xs: Option[]): void => {
    if (xs.length) out.push(xs.splice(Math.floor(g.rnd() * xs.length), 1)[0])
  }
  take(pool)
  take(pool)
  take(extra)
  while (out.length < 3 && (pool.length || extra.length)) take(pool.length ? pool : extra)
  return out
}
export function choose(g: Game, id: string): void {
  if (!g.choice) return
  g.choice = null
  const s = g.ship
  if (id.startsWith('p:')) {
    const f = g.team.find((x) => x.p.id === id.slice(2))
    if (f) f.lv++
  } else if (id === 'heart') {
    s.max++
    s.hearts = Math.min(s.max, s.hearts + 2)
  } else if (id === 'speed') s.speed *= 1.14
  else if (id === 'reach') s.reach *= 1.55
  else if (id === 'planet') g.planet.hp = Math.min(g.planet.max, g.planet.hp + 35)
  s.inv = Math.max(s.inv, 0.8)
}

/** One step. dir: which way the keys push (-1 to 1); to: where the finger or mouse wants the ship. */
export function step(g: Game, dt: number, input: { dir?: { x: number; y: number }; to?: { x: number; y: number } | null }): void {
  if (g.over || g.choice) return
  g.t += dt
  const s = g.ship
  s.inv = Math.max(0, s.inv - dt)
  g.shake = Math.max(0, g.shake - dt)
  g.planet.hurt = Math.max(0, g.planet.hurt - dt)
  // The ship
  let vx = 0
  let vy = 0
  if (input.dir && (input.dir.x || input.dir.y)) {
    const n = Math.max(1, Math.hypot(input.dir.x, input.dir.y))
    vx = (input.dir.x / n) * 265 * s.speed
    vy = (input.dir.y / n) * 265 * s.speed
  } else if (input.to) {
    const d = Math.sqrt(dist2(input.to, s))
    const v = Math.min(d * 14, 430 * s.speed)
    if (d > 1) {
      vx = ((input.to.x - s.x) / d) * v
      vy = ((input.to.y - s.y) / d) * v
    }
  }
  const k = Math.min(1, dt * 16)
  s.vx += (vx - s.vx) * k
  s.vy += (vy - s.vy) * k
  s.x = Math.max(16, Math.min(g.W - 16, s.x + s.vx * dt))
  s.y = Math.max(20, Math.min(H - 84, s.y + s.vy * dt))
  const e = near(g, s, 420)
  const want = Math.hypot(s.vx, s.vy) > 40 ? Math.atan2(s.vy, s.vx) : e ? Math.atan2(e.y - s.y, e.x - s.x) : -Math.PI / 2
  s.face += (((want - s.face + Math.PI * 3) % TAU) - Math.PI) * Math.min(1, dt * 9)

  spawning(g, dt)
  plants(g, dt)
  shots(g, dt)
  things(g, dt)
  enemies(g, dt)
  for (const b of g.bullets) {
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.left -= dt
    if (dist2(b, s) < (b.r + 8) ** 2) {
      b.left = 0
      hurtShip(g)
    } else if (b.x < -20 || b.x > g.W + 20 || b.y < -20 || b.y > H - 60) b.left = 0
  }
  g.bullets = g.bullets.filter((b) => b.left > 0)
  // Light to pick up
  for (const m of g.motes) {
    m.age += dt
    const d = Math.sqrt(dist2(m, s))
    if (d < s.reach || m.age > 14) {
      const v = Math.min(d, (m.age > 14 ? 320 : 520 - d * 2) * dt)
      m.x += ((s.x - m.x) / (d || 1)) * v
      m.y += ((s.y - m.y) / (d || 1)) * v
    }
    if (d < 20) {
      m.n = 0
      g.xp++
      g.news.push('mote')
    }
  }
  g.motes = g.motes.filter((m) => m.n > 0)
  if (g.motes.length > 140) g.motes.splice(0, g.motes.length - 140)
  for (const f of g.fx) {
    f.age += dt
    f.left -= dt
  }
  g.fx = g.fx.filter((f) => f.left > 0)
  if (g.over) return
  if (g.xp >= g.need) {
    g.xp -= g.need
    g.level++
    g.need = Math.round(5 + g.level * 3.6 + g.level * g.level * 0.35)
    const o = options(g)
    if (o.length) {
      g.choice = o
      g.news.push('level')
    }
  }
  // Won: the time's up (and the boss is gone)
  if (g.t >= RUN_SECS && g.bossDone) {
    g.over = { won: true, why: g.setup.boss ? 'boss' : 'time' }
    g.news.push('win')
  } else if (g.setup.boss && g.bossDone && g.t > 56) {
    g.over = { won: true, why: 'boss' }
    g.news.push('win')
  }
}

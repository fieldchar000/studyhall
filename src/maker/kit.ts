// The ready-made parts every Maker page is built from (bundled into the page by scripts/maker-kit.mjs). Claude only
// writes a short build(kit) function that puts them together, so pages look alike, cost little to make and always have
// their facts, sources and questions laid out the same way. Runs in a sealed frame: no network, nothing of the app's.

import {
  AmbientLight, BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Line, LineBasicMaterial, Mesh, MeshStandardMaterial, PerspectiveCamera, Points, PointsMaterial, Raycaster, Scene,
  SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer, Box3
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Fact, Spec } from './spec'

type V3 = [number, number, number]
const COLORS: Record<string, number> = { blue: 0x7196e3, sky: 0xb9cdfb, teal: 0x7cc4cf, violet: 0xa79be0, rose: 0xd48d8f, gold: 0xe0c49a, green: 0x93c2a4, white: 0xe6ecfb, grey: 0x8d99b8 }
const colour = (c?: string | number): number => (typeof c === 'number' ? c : (COLORS[c ?? 'blue'] ?? (/^#[0-9a-f]{6}$/i.test(c ?? '') ? parseInt(c!.slice(1), 16) : COLORS.blue)))
const css = (c?: string | number): string => `#${colour(c).toString(16).padStart(6, '0')}`

const spec = JSON.parse(document.getElementById('spec')!.textContent!) as Spec
const facts = new Map(spec.facts.map((f) => [f.id, f]))
const post = (m: object): void => void (window.parent !== window && window.parent.postMessage({ sh: 'made', ...m }, '*'))
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}
const stage = document.getElementById('stage')!
const ticks: ((t: number, dt: number) => void)[] = []
const draws: (() => void)[] = []
const NAMES: Record<Fact['from'], string> = { slides: 'From your files', general: 'General knowledge', unchecked: 'Unchecked' }

function factLine(id: string | undefined): HTMLElement | null {
  const f = id ? facts.get(id) : undefined
  if (!f) return null
  const p = el('p', `fact ${f.from}`)
  p.append(el('span', '', f.text), ' ', el('small', '', f.where || NAMES[f.from]))
  if (f.quote) (p.lastChild as HTMLElement).title = f.quote
  return p
}

// ---------- 3D ----------

type Opts = { at?: V3; turn?: V3; color?: string | number; clear?: number; name?: string; fact?: string; out?: V3; label?: boolean }
class Thing {
  readonly group = new Group()
  private tag: HTMLElement | null = null
  constructor(
    private owner: Scene3D,
    readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>,
    readonly o: Opts
  ) {
    this.group.add(mesh)
    if (o.at) mesh.position.set(...o.at)
    if (o.turn) mesh.rotation.set(...(o.turn.map((d) => (d * Math.PI) / 180) as V3))
    if (o.label && o.name) this.label(o.name)
  }
  at(x: number, y: number, z: number): this {
    this.mesh.position.set(x, y, z)
    return this.touch()
  }
  /** degrees */
  turn(x: number, y: number, z: number): this {
    this.mesh.rotation.set((x * Math.PI) / 180, (y * Math.PI) / 180, (z * Math.PI) / 180)
    return this.touch()
  }
  scale(x: number, y = x, z = x): this {
    this.mesh.scale.set(Math.max(0.001, x), Math.max(0.001, y), Math.max(0.001, z))
    return this.touch()
  }
  color(c: string | number): this {
    this.mesh.material.color.set(colour(c))
    return this.touch()
  }
  clear(k: number): this {
    const m = this.mesh.material
    m.transparent = k < 1
    m.opacity = k
    m.depthWrite = k > 0.7
    m.needsUpdate = true
    return this.touch()
  }
  glow(k: number): this {
    this.mesh.material.emissive = new Color(this.mesh.material.color).multiplyScalar(Math.max(0, Math.min(1, k)) * 0.8)
    return this.touch()
  }
  show(on: boolean): this {
    this.group.visible = on
    return this.touch()
  }
  label(text: string): this {
    if (!text) {
      this.tag?.remove()
      this.tag = null
    } else {
      this.tag ??= this.owner.tags.appendChild(el('span', 'tag'))
      this.tag.textContent = text
    }
    return this.touch()
  }
  place(cam: PerspectiveCamera, w: number, h: number): void {
    if (!this.tag) return
    const p = this.mesh.getWorldPosition(new Vector3()).project(cam)
    this.tag.style.display = this.group.visible && p.z < 1 ? '' : 'none'
    this.tag.style.transform = `translate(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px) translate(-50%, -150%)`
  }
  private touch(): this {
    this.owner.dirty = true
    return this
  }
}
class Scene3D {
  readonly tags = el('div', 'tags')
  dirty = true
  private things: Thing[] = []
  private gl: WebGLRenderer
  private scene = new Scene()
  private root = new Group()
  private cam = new PerspectiveCamera(36, 1, 0.05, 500)
  private orbit: OrbitControls
  private frame = el('div', 'view')
  private note = el('div', 'note')
  private apart = 0
  private framed = false
  private from: V3 = [0.45, 0.35, 1]
  constructor(o: { height?: number; from?: V3 } = {}) {
    const canvas = el('canvas')
    this.frame.style.height = `min(${o.height ?? 440}px, 68vh)`
    if (o.from) this.from = o.from
    this.frame.append(canvas, this.tags, this.note)
    stage.append(this.frame)
    this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.gl.outputColorSpace = SRGBColorSpace
    this.gl.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2))
    const key = new DirectionalLight(0xffffff, 2.1)
    key.position.set(4, 7, 9)
    const rim = new DirectionalLight(0x86a8ff, 2.4)
    rim.position.set(-6, 3, -8)
    this.scene.add(new HemisphereLight(0xcfdcff, 0x1b2448, 1.15), new AmbientLight(0x8fa4dd, 0.35), key, rim, this.root)
    this.orbit = new OrbitControls(this.cam, canvas)
    this.orbit.enableDamping = true
    this.orbit.addEventListener('change', () => (this.dirty = true))
    new ResizeObserver(() => this.resize()).observe(this.frame)
    let down = [0, 0]
    canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]))
    canvas.addEventListener('pointerup', (e) => Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7 && this.tap(e))
    draws.push(() => this.draw())
  }
  private add(geo: BufferGeometry, o: Opts): Thing {
    const k = o.clear ?? 1
    const mat = new MeshStandardMaterial({ color: colour(o.color), roughness: 0.5, metalness: 0.08, side: DoubleSide, transparent: k < 1, opacity: k, depthWrite: k > 0.7 })
    const mesh = new Mesh(geo, mat)
    mesh.renderOrder = k < 1 ? 2 : 1
    const t = new Thing(this, mesh, o)
    this.things.push(t)
    this.root.add(t.group)
    if (o.out && !this.frame.querySelector('input'))
      this.control('Pull apart', (v) => {
        this.apart = v
        for (const x of this.things) if (x.o.out) x.group.position.set(...x.o.out).multiplyScalar(v)
        this.dirty = true
      })
    this.dirty = true
    return t
  }
  ball = (r: number, o: Opts = {}): Thing => this.add(new SphereGeometry(r, 40, 28), o)
  box3 = (w: number, h: number, d: number, o: Opts = {}): Thing => this.add(new BoxGeometry(w, h, d), o)
  rod = (r: number, h: number, o: Opts = {}): Thing => this.add(new CylinderGeometry(r, r, h, 36), o)
  cone = (r: number, h: number, o: Opts = {}): Thing => this.add(new ConeGeometry(r, h, 36), o)
  pill = (r: number, h: number, o: Opts = {}): Thing => this.add(new CapsuleGeometry(r, h, 10, 28), o)
  ring = (r: number, thick: number, o: Opts = {}): Thing => this.add(new TorusGeometry(r, thick, 16, 64), o)
  /** an open pipe along points; clear ones let you see what's inside */
  tube = (points: V3[], r: number, o: Opts = {}): Thing => this.add(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), Math.max(24, points.length * 14), r, 24, false), o)
  /** many small dots that move: s.dots(200, { color }).set((i, t) => [x, y, z]) each tick */
  dots(n: number, o: { color?: string | number; size?: number } = {}): { set: (f: (i: number) => V3) => void; show: (on: boolean) => void } {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(Math.min(n, 4000) * 3), 3))
    const pts = new Points(geo, new PointsMaterial({ color: colour(o.color ?? 'sky'), size: o.size ?? 0.12, sizeAttenuation: true, transparent: true, opacity: 0.95 }))
    pts.frustumCulled = false
    this.root.add(pts)
    return {
      set: (f) => {
        const a = geo.attributes.position
        for (let i = 0; i < a.count; i++) a.setXYZ(i, ...f(i))
        a.needsUpdate = true
        this.dirty = true
      },
      show: (on) => ((pts.visible = on), (this.dirty = true))
    }
  }
  line(points: V3[], c: string | number = 'sky'): void {
    this.root.add(new Line(new BufferGeometry().setFromPoints(points.map((p) => new Vector3(...p))), new LineBasicMaterial({ color: colour(c) })))
  }
  /** something to do every frame: t is seconds since it started (it stops while paused) */
  tick(f: (t: number, dt: number) => void): void {
    ticks.push(f)
    playButton()
  }
  private control(label: string, set: (v: number) => void): void {
    const l = el('label', 'apart', label)
    const i = el('input')
    Object.assign(i, { type: 'range', min: '0', max: '1', step: '0.01', value: '0' })
    i.addEventListener('input', () => set(Number(i.value)))
    l.append(i)
    this.frame.append(l)
  }
  private tap(e: PointerEvent): void {
    const r = this.gl.domElement.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.cam)
    const hits = ray.intersectObjects(this.things.filter((t) => t.group.visible && t.o.name).map((t) => t.mesh), false)
    const of = (m: unknown): Thing => this.things.find((t) => t.mesh === m)!
    const hit = hits.find((h) => of(h.object).mesh.material.opacity > 0.6) ?? hits[0]
    for (const t of this.things) t.mesh.material.emissive.setHex(hit && of(hit.object) === t ? 0x2c4f9e : 0)
    this.note.replaceChildren()
    if (hit) {
      const t = of(hit.object)
      this.note.append(el('b', '', t.o.name))
      const f = factLine(t.o.fact)
      if (f) this.note.append(f)
    }
    this.dirty = true
  }
  private resize(): void {
    const [w, h] = [Math.max(1, this.frame.clientWidth), Math.max(1, this.frame.clientHeight)]
    this.gl.setSize(w, h, false)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    this.dirty = true
  }
  private draw(): void {
    if (!this.framed) {
      this.resize()
      // (the whole thing in view, once everything's been added)
      const b = new Box3().setFromObject(this.root)
      if (b.isEmpty()) return
      const c = b.getCenter(new Vector3())
      const s = b.getSize(new Vector3())
      const t = Math.tan((this.cam.fov * Math.PI) / 360)
      const d = Math.max(s.y / 2 / t, Math.hypot(s.x, s.z * 0.6) / 2 / (t * this.cam.aspect)) * 1.2 + s.z * 0.4
      this.cam.position.copy(new Vector3(...this.from).normalize().multiplyScalar(d)).add(c)
      this.orbit.target.copy(c)
      this.orbit.maxDistance = d * 3
      this.orbit.minDistance = d * 0.1
      this.framed = true
    }
    this.orbit.update()
    if (!this.dirty) return
    this.dirty = false
    this.gl.render(this.scene, this.cam)
    for (const t of this.things) t.place(this.cam, this.frame.clientWidth, this.frame.clientHeight)
  }
}

// ---------- Controls ----------

const panel = (): HTMLElement => stage.querySelector<HTMLElement>('.controls:last-child') ?? stage.appendChild(el('div', 'controls'))
function slider(o: { label: string; min: number; max: number; step?: number; value: number; unit?: string }, set: (v: number) => void): { set: (v: number) => void; readonly value: number } {
  const row = el('label', 'slider')
  const i = el('input')
  const step = o.step ?? (o.max - o.min) / 100
  Object.assign(i, { type: 'range', min: String(o.min), max: String(o.max), step: String(step), value: String(o.value) })
  const places = Math.max(0, Math.min(3, -Math.floor(Math.log10(step) + 1e-9)))
  const out = el('output')
  const show = (): void => void (out.textContent = `${Number(i.value).toFixed(places)}${o.unit ? ` ${o.unit}` : ''}`)
  i.addEventListener('input', () => (show(), set(Number(i.value))))
  row.append(el('span', '', o.label), i, out)
  panel().append(row)
  show()
  later.push(() => set(Number(i.value)))
  return {
    set: (v) => ((i.value = String(v)), show(), set(Number(i.value))),
    get value() {
      return Number(i.value)
    }
  }
}
function buttons(label: string, names: string[], set: (i: number) => void, first = 0): void {
  const row = el('div', 'choice')
  if (label) row.append(el('span', '', label))
  const bs = names.map((n, i) => {
    const b = el('button', '', n)
    b.addEventListener('click', () => pick(i))
    return b
  })
  const pick = (i: number): void => {
    bs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))
    set(i)
  }
  row.append(...bs)
  panel().append(row)
  later.push(() => pick(first))
}
function readout(label: string, unit = ''): (v: number | string) => void {
  const box = el('div', 'readout')
  const v = el('b')
  box.append(el('span', '', label), v)
  panel().append(box)
  return (x) => void (v.textContent = `${typeof x === 'number' ? (Math.abs(x) >= 100 ? Math.round(x) : Number(x.toPrecision(3))) : x}${unit ? ` ${unit}` : ''}`)
}
const svg = (tag: string, a: Record<string, string | number>, text = ''): SVGElement => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v))
  if (text) e.textContent = text
  return e
}
/** Lines of y against x, with a dot at the x you're on. */
function chart(o: { x: string; y: string; from: number; to: number; lines: { name: string; f: (x: number) => number; color?: string }[]; min?: number; max?: number }): { mark: (x: number) => void; redraw: () => void } {
  const [W, H, L, B, T] = [640, 270, 56, 40, 16]
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `${o.y} against ${o.x}` })
  const wrap = el('figure', 'chart-box')
  const key = el('figcaption')
  wrap.append(s as unknown as HTMLElement, key)
  stage.append(wrap)
  const kinds = ['sky', 'gold', 'rose', 'green', 'violet']
  let at: number | null = null
  const redraw = (): void => {
    const xs = Array.from({ length: 121 }, (_, i) => o.from + ((o.to - o.from) * i) / 120)
    const all = o.lines.map((l) => xs.map((x) => l.f(x)))
    const ok = all.flat().filter(Number.isFinite)
    const lo = o.min ?? Math.min(0, ...ok)
    const hi = o.max ?? ((Math.max(...ok) - lo) * 1.08 + lo || 1)
    const X = (x: number): number => L + ((x - o.from) / (o.to - o.from || 1)) * (W - L - 14)
    const Y = (y: number): number => H - B - ((Math.min(hi, Math.max(lo, y)) - lo) / (hi - lo || 1)) * (H - B - T)
    const num = (v: number): string => String(Number(v.toPrecision(3)))
    s.replaceChildren()
    for (let i = 0; i <= 4; i++) {
      const y = lo + ((hi - lo) * i) / 4
      s.append(svg('line', { x1: L, x2: W - 14, y1: Y(y), y2: Y(y), class: 'grid' }), svg('text', { x: L - 8, y: Y(y) + 4, 'text-anchor': 'end' }, num(y)))
      const x = o.from + ((o.to - o.from) * i) / 4
      s.append(svg('text', { x: X(x), y: H - B + 18, 'text-anchor': 'middle' }, num(x)))
    }
    s.append(svg('text', { x: (L + W) / 2, y: H - 4, 'text-anchor': 'middle', class: 'axis' }, o.x), svg('text', { x: 14, y: (H - B + T) / 2, transform: `rotate(-90 14 ${(H - B + T) / 2})`, 'text-anchor': 'middle', class: 'axis' }, o.y))
    key.replaceChildren()
    o.lines.forEach((l, k) => {
      const c = css(l.color ?? kinds[k % 5])
      s.append(svg('path', { d: all[k].map((y, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)} ${Y(y).toFixed(1)}`).join(''), stroke: c, class: 'line' }))
      if (at != null) s.append(svg('circle', { cx: X(at), cy: Y(l.f(at)), r: 5, fill: c, class: 'dot' }))
      const i = el('i')
      i.style.background = c
      const n = el('span')
      n.append(i, l.name)
      if (o.lines.length > 1) key.append(n)
    })
  }
  later.push(redraw)
  return { mark: (x) => ((at = Math.min(o.to, Math.max(o.from, x))), redraw()), redraw }
}
/** One step at a time; show(i) runs as you reach it. Each step's words are one or more facts. */
function steps(list: { title: string; facts?: string[]; show?: () => void }[]): void {
  const box = el('section', 'steps')
  const body = el('div')
  const nav = el('nav')
  const [prev, next] = [el('button', '', 'Back'), el('button', 'main', 'Next')]
  const n = el('span')
  nav.append(prev, n, next)
  box.append(body, nav)
  stage.append(box)
  let i = 0
  const go = (k: number): void => {
    i = Math.min(list.length - 1, Math.max(0, k))
    const s = list[i]
    body.replaceChildren(el('h3', '', s.title), ...(s.facts ?? []).map(factLine).filter((x): x is HTMLElement => !!x))
    n.textContent = `${i + 1} of ${list.length}`
    prev.disabled = i === 0
    next.disabled = i === list.length - 1
    s.show?.()
  }
  prev.addEventListener('click', () => go(i - 1))
  next.addEventListener('click', () => go(i + 1))
  later.push(() => go(0))
}
/** Boxes joined by arrows, laid out in columns; tap one for its fact. */
function diagram(o: { nodes: { id: string; text: string; col: number; fact?: string; color?: string }[]; links: [string, string, string?][] }): { light: (...ids: string[]) => void } {
  const narrow = innerWidth < 620
  const cols = [...new Set(o.nodes.map((n) => n.col))].sort((a, b) => a - b).map((c) => o.nodes.filter((n) => n.col === c))
  const most = Math.max(...cols.map((c) => c.length))
  const [BW, BH] = [150, 54]
  const W = narrow ? Math.max(340, most * (BW + 20)) : Math.max(560, cols.length * (BW + 66))
  const H = narrow ? cols.length * (BH + 52) + 20 : Math.max(200, most * (BH + 30) + 20)
  const pos = new Map<string, [number, number]>()
  cols.forEach((c, i) =>
    c.forEach((n, k) => {
      const main = (i + 0.5) / cols.length
      const cross = (k + 0.5) / c.length
      pos.set(n.id, narrow ? [cross * W, main * H] : [main * W, cross * H])
    })
  )
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'diagram' })
  s.append(svg('defs', {}))
  s.firstElementChild!.innerHTML = '<marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#9fb4ea"/></marker>'
  const edge = ([x, y]: [number, number], [tx, ty]: [number, number]): [number, number] => {
    const k = Math.min((BW / 2 + 5) / (Math.abs(tx - x) || 0.001), (BH / 2 + 5) / (Math.abs(ty - y) || 0.001))
    return [x + (tx - x) * Math.min(0.48, k), y + (ty - y) * Math.min(0.48, k)]
  }
  for (const [a, b, text] of o.links) {
    const [p, q] = [pos.get(a), pos.get(b)]
    if (!p || !q) continue
    const [s1, s2] = [edge(p, q), edge(q, p)]
    s.append(svg('line', { x1: s1[0], y1: s1[1], x2: s2[0], y2: s2[1], class: 'link', 'marker-end': 'url(#a)' }))
    if (text) s.append(svg('text', { x: (s1[0] + s2[0]) / 2, y: (s1[1] + s2[1]) / 2 - 6, 'text-anchor': 'middle', class: 'link-text' }, text))
  }
  const note = el('div', 'note under')
  const boxes = new Map<string, SVGElement>()
  for (const n of o.nodes) {
    const [x, y] = pos.get(n.id)!
    const g = svg('g', { class: 'node', tabindex: 0, role: 'button', transform: `translate(${x - BW / 2} ${y - BH / 2})` })
    const f = svg('foreignObject', { width: BW, height: BH })
    f.append(el('div', '', n.text))
    g.append(svg('rect', { width: BW, height: BH, rx: 11, stroke: css(n.color ?? 'sky') }), f)
    const open = (): void => {
      boxes.forEach((e) => e.classList.toggle('on', e === g))
      note.replaceChildren(el('b', '', n.text), ...[factLine(n.fact)].filter((e): e is HTMLElement => !!e))
    }
    g.addEventListener('click', open)
    g.addEventListener('keydown', (e) => (e as KeyboardEvent).key === 'Enter' && open())
    boxes.set(n.id, g)
    s.append(g)
  }
  const wrap = el('div', 'diagram-box')
  wrap.append(s as unknown as HTMLElement)
  stage.append(wrap, note)
  return { light: (...ids) => boxes.forEach((e, id) => e.classList.toggle('on', ids.includes(id))) }
}

// ---------- The page round it ----------

const later: (() => void)[] = []
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
let clock = 0
let speed = 1
function playButton(): void {
  if (document.getElementById('play')) return
  const row = el('div', 'choice')
  const b = el('button', '', playing ? 'Pause' : 'Play')
  b.id = 'play'
  b.addEventListener('click', () => {
    playing = !playing
    b.textContent = playing ? 'Pause' : 'Play'
  })
  const slow = el('button', '', 'Slow')
  slow.addEventListener('click', () => {
    speed = speed === 1 ? 0.3 : 1
    slow.setAttribute('aria-pressed', String(speed !== 1))
  })
  row.append(b, slow)
  panel().append(row)
}
function questions(): void {
  const host = document.getElementById('questions')!
  if (!spec.questions.length && !spec.explain) return
  host.append(el('h2', '', spec.questions.some((q) => q.ref) ? 'Your worksheet' : 'Check yourself'))
  spec.questions.forEach((q) => {
    const c = el('section', 'q')
    if (q.ref) c.append(el('small', '', q.ref))
    c.append(el('p', 'ask', q.ask))
    const after = el('div')
    const hint = el('button', 'quiet', 'Hint')
    hint.addEventListener('click', () => hint.replaceWith(el('p', 'hint', q.hint)))
    const os = q.options.map((o) => {
      const b = el('button', 'option', o)
      b.addEventListener('click', () => {
        os.forEach((x) => ((x.disabled = true), x.classList.toggle('right', x.textContent === q.answer)))
        if (o !== q.answer) {
          b.classList.add('wrong')
          post({ kind: 'miss', ask: q.ask, options: q.options, answer: q.answer })
        }
        hint.remove()
        after.append(el('p', '', q.apply))
        const f = factLine(q.fact)
        if (f) after.append(f)
      })
      return b
    })
    c.append(...os, hint, after)
    host.append(c)
  })
  // (marking an explanation needs the app: a page opened on its own leaves it out)
  if (spec.explain && window.parent !== window) {
    const c = el('section', 'q')
    const t = el('textarea')
    t.rows = 3
    t.placeholder = 'In your own words'
    const b = el('button', 'main', 'Check')
    const out = el('p', 'hint')
    b.addEventListener('click', () => {
      if (t.value.trim().length < 8) return
      b.disabled = true
      out.textContent = 'Checking…'
      post({ kind: 'explain', given: t.value.trim().slice(0, 2000) })
    })
    window.addEventListener('message', (e) => {
      if (e.source !== window.parent || e.data?.sh !== 'studyhall' || e.data.kind !== 'marked') return
      b.disabled = false
      out.textContent = String(e.data.feedback ?? '')
    })
    c.append(el('small', '', 'Explain it back'), el('p', 'ask', spec.explain.ask), t, b, out)
    host.append(c)
  }
}
function sources(): void {
  const host = document.getElementById('sources')!
  const by = (f: Fact['from']): Fact[] => spec.facts.filter((x) => x.from === f)
  const d = el('details')
  const un = by('unchecked').length
  d.append(el('summary', '', `Facts and where they’re from${un ? ` (${un} unchecked)` : ''}`))
  for (const k of ['slides', 'general', 'unchecked'] as const) {
    if (!by(k).length) continue
    d.append(el('h3', '', NAMES[k]))
    if (k === 'unchecked') d.append(el('p', 'hint', 'These couldn’t be matched to a source. Check them before you rely on them.'))
    for (const f of by(k)) d.append(factLine(f.id)!)
  }
  host.append(d)
  if (spec.simplified) host.append(el('p', 'hint', `Simplified: ${spec.simplified}`))
}

const kit = {
  scene: (o?: { height?: number; from?: V3 }): object => {
    const s = new Scene3D(o)
    return Object.assign(s, { box: s.box3 })
  },
  slider,
  buttons,
  readout,
  chart,
  steps,
  diagram,
  tick: (f: (t: number, dt: number) => void): void => void (ticks.push(f), playButton()),
  /** shows a fact's words under what's above */
  fact: (id: string): void => void stage.append(factLine(id) ?? '')
}
const fail = (m: string): void => {
  if (!document.getElementById('broke')) {
    const p = el('p', 'hint', window.parent === window ? 'Part of this page didn’t load.' : 'Part of this page didn’t work. Ask for a fix below.')
    p.id = 'broke'
    stage.prepend(p)
  }
  post({ kind: 'error', message: m.slice(0, 400) })
}
window.addEventListener('error', (e) => fail(e.message))
document.title = spec.title
document.getElementById('title')!.textContent = spec.title
document.getElementById('intro')!.textContent = spec.intro
questions()
sources()
if (spec.explorer) {
  const b = el('button', '', 'See the real thing in Explorer')
  b.addEventListener('click', () => post({ kind: 'explore', id: spec.explorer }))
  if (window.parent !== window) document.getElementById('intro')!.after(b)
}
window.addEventListener('DOMContentLoaded', () => {
  try {
    ;(window as unknown as { __build: (k: typeof kit) => void }).__build(kit)
    later.forEach((f) => f())
    post({ kind: 'ready' })
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e))
  }
  let last = performance.now()
  let broke = false
  const loop = (now: number): void => {
    requestAnimationFrame(loop)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (broke) return
    try {
      if (playing && ticks.length) {
        clock += dt * speed
        for (const f of ticks) f(clock, dt * speed)
      }
      for (const d of draws) d()
    } catch (e) {
      broke = true
      fail(e instanceof Error ? e.message : String(e))
    }
  }
  requestAnimationFrame(loop)
})

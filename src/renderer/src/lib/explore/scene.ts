// The 3D viewer: turn it round, pull it apart, peel layers, tap a part. It draws only when something changes.

import { AmbientLight, Box3, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Built, Layer, Part } from './types'

type Piece = { part: Part; holder: Group; inner: Group; mesh: Mesh; mat: MeshStandardMaterial; out: Vector3; box: Box3; clear: number }

export class ExploreScene {
  private gl: WebGLRenderer
  private scene = new Scene()
  private cam = new PerspectiveCamera(35, 1, 0.05, 400)
  private orbit: OrbitControls
  private root = new Group()
  private pieces: Piece[] = []
  private built: Built | null = null
  private frame = 0
  private dirty = true
  private apart = 0
  private wantApart = 0
  private running = false
  private clock = 0
  private stood = 0
  private last = 0
  private chosen: string | null = null
  private over: string | null = null
  private hidden = new Set<string>()
  private offLayers = new Set<string>()
  private fly: { target: Vector3; pos: Vector3 } | null = null
  private ro: ResizeObserver
  private size = 10
  /** pixels covered by the list (left) and the bar (bottom) */
  private pad = { left: 0, bottom: 0 }
  onPick: (p: Part | null) => void = () => {}

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.gl.outputColorSpace = SRGBColorSpace
    this.gl.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.75 : 2))
    const key = new DirectionalLight(0xffffff, 2.1)
    key.position.set(4, 7, 9)
    const rim = new DirectionalLight(0x86a8ff, 2.4)
    rim.position.set(-6, 3, -8)
    this.scene.add(new HemisphereLight(0xcfdcff, 0x1b2448, 1.15), new AmbientLight(0x8fa4dd, 0.35), key, rim, this.root)
    this.orbit = new OrbitControls(this.cam, canvas)
    this.orbit.enableDamping = true
    this.orbit.dampingFactor = 0.09
    this.orbit.addEventListener('change', () => (this.dirty = true))
    this.orbit.addEventListener('start', () => (this.fly = null))
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas.parentElement!)
    let down = { x: 0, y: 0, t: 0 }
    canvas.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY, t: Date.now() }))
    canvas.addEventListener('pointerup', (e) => {
      // (a tap, not the end of a turn)
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7 || Date.now() - down.t > 600) return
      const p = this.at(e)
      this.choose(p?.part.id ?? null)
      this.onPick(p?.part ?? null)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return
      const id = this.at(e)?.part.id ?? null
      canvas.style.cursor = id ? 'pointer' : 'grab'
      if (id !== this.over) {
        this.over = id
        this.paint()
      }
    })
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    canvas.addEventListener('webglcontextrestored', () => (this.dirty = true))
    this.resize()
    const loop = (now: number): void => {
      this.frame = requestAnimationFrame(loop)
      this.step(Math.min(0.05, (now - this.last) / 1000))
      this.last = now
    }
    this.frame = requestAnimationFrame(loop)
  }

  load(built: Built, layers: Layer[]): void {
    this.clear()
    this.built = built
    for (const part of built.parts) {
      const layer = layers.find((l) => l.id === part.layer)
      const clear = part.clear ?? layer?.clear ?? 1
      const mat = new MeshStandardMaterial({ color: part.color ?? layer?.color ?? 0xaab8d8, roughness: 0.55, metalness: 0.08, side: DoubleSide, transparent: clear < 1, opacity: clear, depthWrite: clear > 0.7 })
      const mesh = new Mesh(part.geo, mat)
      mesh.userData.id = part.id
      if (part.turn) mesh.rotation.set(...part.turn)
      // (see-through parts last, so what's inside them shows)
      mesh.renderOrder = clear < 1 ? 2 : 1
      const inner = new Group()
      if (part.at) inner.position.set(...part.at)
      inner.add(mesh)
      const holder = new Group()
      holder.add(inner)
      this.root.add(holder)
      holder.updateMatrixWorld(true)
      this.pieces.push({ part, holder, inner, mesh, mat, clear, out: new Vector3(), box: new Box3() })
    }
    // (machines start in a pose they can really be in)
    built.run?.(0, (id) => this.pieces.find((p) => p.part.id === id)?.inner)
    for (const p of this.pieces) {
      p.holder.updateMatrixWorld(true)
      p.box.setFromObject(p.mesh, true)
    }
    const whole = this.extent(0)
    const mid = whole.getCenter(new Vector3())
    this.size = whole.getSize(new Vector3()).length() || 10
    for (const p of this.pieces) {
      if (p.part.out) p.out.set(...p.part.out)
      else p.out.copy(p.box.getCenter(new Vector3())).sub(mid).multiplyScalar(0.95)
    }
    this.root.position.copy(mid).multiplyScalar(-1)
    for (const l of layers) if (l.off) this.offLayers.add(l.id)
    this.home(true)
    this.paint()
  }

  /** The space everything takes up when pulled apart this far. */
  private extent(apart: number): Box3 {
    const box = new Box3()
    for (const p of this.pieces) box.union(p.box.clone().translate(p.out.clone().multiplyScalar(apart)))
    return box
  }
  /** How far back to stand to see all of it, in the part of the window that's free. */
  private distance(apart: number): number {
    const s = this.extent(apart).getSize(new Vector3())
    const el = this.canvas.parentElement!
    const [w, h] = [Math.max(120, el.clientWidth - this.pad.left), Math.max(120, el.clientHeight - this.pad.bottom - 70)]
    const t = Math.tan((this.cam.fov * Math.PI) / 360) / el.clientHeight
    return Math.max(s.y / 2 / (t * h), Math.hypot(s.x, s.z * 0.6) / 2 / (t * w)) * 1.12 + s.z * 0.45
  }
  /** Back to the whole thing, seen from the front. */
  home(now = false): void {
    const d = this.distance(now ? 0 : this.wantApart)
    const pos = new Vector3(0.42, 0.26, 1).normalize().multiplyScalar(d)
    this.stood = d
    this.orbit.minDistance = this.size * 0.06
    this.orbit.maxDistance = d * 3.5
    if (now) {
      this.cam.position.copy(pos)
      this.orbit.target.set(0, 0, 0)
      this.fly = null
    } else this.fly = { target: new Vector3(), pos }
    this.dirty = true
  }
  explode(x: number): void {
    this.wantApart = x
  }
  run(on: boolean): void {
    this.running = on
  }
  setLayers(off: Set<string>): void {
    this.offLayers = new Set(off)
    this.paint()
  }
  hide(ids: Iterable<string>): void {
    this.hidden = new Set(ids)
    this.paint()
  }
  /** Light up a part; with `go`, turn and move in to look at it. */
  choose(id: string | null, go = false): void {
    this.chosen = id
    this.paint()
    const p = this.pieces.find((x) => x.part.id === id)
    if (!p || !go) return
    this.root.updateMatrixWorld(true)
    const b = new Box3().setFromObject(p.mesh)
    const c = b.getCenter(new Vector3())
    const r = Math.max(b.getSize(new Vector3()).length(), this.size * 0.16)
    // (from the side of the model the part is on, so nothing big is in the way)
    const from = c.clone().setY(c.y * 0.3)
    if (from.length() < this.size * 0.03) from.set(0.3, 0.2, 1)
    from.normalize().add(new Vector3(0, 0.12, 0.35)).normalize()
    this.fly = { target: c, pos: c.clone().add(from.multiplyScalar(r * 2.3)) }
  }
  visible(id: string): boolean {
    const p = this.pieces.find((x) => x.part.id === id)
    return !!p && p.holder.visible
  }

  private at(e: PointerEvent): Piece | undefined {
    const r = this.canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.cam)
    const hits = ray.intersectObjects(this.pieces.filter((p) => p.holder.visible).map((p) => p.mesh), false)
    const of = (h: (typeof hits)[number]): Piece | undefined => this.pieces.find((p) => p.part.id === h.object.userData.id)
    // What's inside a see-through part counts first.
    const solid = hits.find((h) => (of(h)?.clear ?? 1) > 0.6)
    return hits.length ? of(solid ?? hits[0]) : undefined
  }
  private paint(): void {
    for (const p of this.pieces) {
      p.holder.visible = !this.hidden.has(p.part.id) && (!this.offLayers.has(p.part.layer) || p.part.id === this.chosen)
      const on = p.part.id === this.chosen
      const dim = this.chosen != null && !on
      p.mat.emissive = new Color(on ? 0x4f82ff : p.part.id === this.over ? 0x28438c : 0x000000)
      p.mat.emissiveIntensity = on ? 0.75 : 0.6
      const o = on ? Math.max(0.9, p.clear) : dim ? Math.min(p.clear, 0.3) : p.clear
      if (p.mat.transparent !== o < 1) p.mat.needsUpdate = true
      p.mat.transparent = o < 1
      p.mat.opacity = o
      p.mat.depthWrite = o > 0.7
      p.mesh.renderOrder = o < 1 ? 2 : 1
    }
    this.dirty = true
  }
  private step(dt: number): void {
    if (Math.abs(this.wantApart - this.apart) > 0.0005) {
      this.apart += (this.wantApart - this.apart) * Math.min(1, dt * 9)
      const was = this.stood
      for (const p of this.pieces) p.holder.position.copy(p.out).multiplyScalar(this.apart)
      // (kept in the middle, and the camera backs off as it spreads)
      this.root.position.copy(this.extent(this.apart).getCenter(new Vector3())).multiplyScalar(-1)
      this.stood = this.distance(this.apart)
      if (!this.fly && this.chosen == null) this.cam.position.sub(this.orbit.target).multiplyScalar(this.stood / (was || this.stood)).add(this.orbit.target)
      this.dirty = true
    }
    if (this.running && this.built?.run) {
      this.clock += dt
      this.built.run(this.clock, (id) => this.pieces.find((p) => p.part.id === id)?.inner)
      this.dirty = true
    }
    if (this.fly) {
      const k = Math.min(1, dt * 5)
      this.cam.position.lerp(this.fly.pos, k)
      this.orbit.target.lerp(this.fly.target, k)
      if (this.cam.position.distanceTo(this.fly.pos) < this.size * 0.002) this.fly = null
      this.dirty = true
    }
    this.orbit.update()
    if (!this.dirty) return
    this.dirty = false
    this.gl.render(this.scene, this.cam)
  }
  private resize(): void {
    const el = this.canvas.parentElement!
    const [w, h] = [Math.max(1, el.clientWidth), Math.max(1, el.clientHeight)]
    this.gl.setSize(w, h, false)
    this.cam.aspect = w / h
    const narrow = innerWidth < 768
    const bare = el.clientHeight < 300
    this.pad = { left: narrow || bare ? 0 : 268, bottom: bare ? 0 : narrow ? 110 : 84 }
    this.cam.setViewOffset(w, h, -this.pad.left / 2, this.pad.bottom / 2 - 20, w, h)
    this.cam.updateProjectionMatrix()
    this.dirty = true
  }
  private clear(): void {
    for (const p of this.pieces) {
      p.mesh.geometry.dispose()
      p.mat.dispose()
      this.root.remove(p.holder)
    }
    this.pieces = []
    this.chosen = this.over = null
    this.hidden.clear()
    this.offLayers.clear()
    this.apart = this.wantApart = this.clock = 0
    this.root.position.set(0, 0, 0)
  }
  dispose(): void {
    cancelAnimationFrame(this.frame)
    this.ro.disconnect()
    this.orbit.dispose()
    this.clear()
    this.gl.dispose()
  }
}

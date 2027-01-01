// Small helpers for building models out of simple shapes. Everything is about 10 units across.

import { BoxGeometry, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, Euler, ExtrudeGeometry, LatheGeometry, Matrix4, Path, Quaternion, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
export const move = (g: BufferGeometry, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]): BufferGeometry =>
  g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...scale)))
export const ball = (r: number, at?: V3, scale?: V3, detail = 24): BufferGeometry => move(new SphereGeometry(r, detail, Math.round(detail * 0.7)), at, undefined, scale)
/** a hollow ball, cut open by `gap` (radians) towards you; `half`: only the top or bottom of it */
export const shell = (r: number, gap: number, half?: 'top' | 'bottom'): BufferGeometry => new SphereGeometry(r, 48, 32, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, half === 'bottom' ? Math.PI / 2 : 0, half ? Math.PI / 2 : Math.PI)
export const rod = (r: number, h: number, at?: V3, turn?: V3, r2 = r, seg = 32): BufferGeometry => move(new CylinderGeometry(r2, r, h, seg), at, turn)
export const box = (x: number, y: number, z: number, at?: V3, turn?: V3): BufferGeometry => move(new BoxGeometry(x, y, z), at, turn)
export const pill = (r: number, h: number, at?: V3, turn?: V3): BufferGeometry => move(new CapsuleGeometry(r, h, 8, 18), at, turn)
export const donut = (r: number, t: number, at?: V3, turn?: V3, arc = Math.PI * 2): BufferGeometry => move(new TorusGeometry(r, t, 14, 56, arc), at, turn)
export const pipe = (pts: V3[], r: number, closed = false, seg = pts.length * 8): BufferGeometry => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), closed), seg, r, 10, closed)
/** spun round the y axis from [radius, height] points */
export const spun = (pts: [number, number][], from = 0, sweep = Math.PI * 2, seg = 64): BufferGeometry => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg, from, sweep)
/** a ring (tube with thickness) around y, cut open by `gap` towards you */
export const ring = (outer: number, inner: number, h: number, gap = 0): BufferGeometry => spun([[inner, -h / 2], [outer, -h / 2], [outer, h / 2], [inner, h / 2], [inner, -h / 2]], gap / 2, Math.PI * 2 - gap)
export const both = (...gs: BufferGeometry[]): BufferGeometry => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => (Object.keys(g.attributes).forEach((k) => k !== 'position' && k !== 'normal' && g.deleteAttribute(k)), g)))
/** a flat outline pushed into a slab of thickness h lying on the xz plane (around y = 0) */
export const slab = (outline: [number, number][], h: number, holes: { at?: [number, number]; r: number }[] = [], cut?: [number, number][]): BufferGeometry => {
  const s = new Shape(outline.map(([x, y]) => new Vector2(x, y)))
  for (const o of holes) s.holes.push(new Path().absarc(o.at?.[0] ?? 0, o.at?.[1] ?? 0, o.r, 0, Math.PI * 2, true) as Path)
  if (cut) s.holes.push(new Path(cut.map(([x, y]) => new Vector2(x, y))))
  return move(new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 40 }), [0, h / 2, 0], [Math.PI / 2, 0, 0])
}
export const circle = (r: number, n = 72): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r])
/** a gear's outline: a tooth centred on angle 0. (For a ring gear's inside, swap which way the teeth point.) */
export function teeth(n: number, m: number, inside = false): [number, number][] {
  const R = (n * m) / 2
  const [low, high] = inside ? [R + 1.15 * m, R - 0.9 * m] : [R - 1.15 * m, R + 0.95 * m]
  const p = (Math.PI * 2) / n
  return Array.from({ length: n }, (_, i) => i * p).flatMap((a) => (([[-0.32, low], [-0.15, high], [0.15, high], [0.32, low]] as const).map(([f, r]) => [Math.cos(a + f * p) * r, Math.sin(a + f * p) * r]) as [number, number][]))
}
/** evenly scattered points in a ball, the same every time */
export function scatter(n: number, seed = 1): V3[] {
  const out: V3[] = []
  let s = seed
  const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647)
  while (out.length < n) {
    const p: V3 = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]
    if (Math.hypot(...p) < 1) out.push(p)
  }
  return out
}

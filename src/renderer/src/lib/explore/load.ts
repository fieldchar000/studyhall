/// <reference types="vite/client" />
// The anatomy models: one small file each (made from BodyParts3D by scripts/anatomy.mjs), loaded when opened.

import { BufferAttribute, BufferGeometry } from 'three'
import type { Part } from './types'
import { whatIs } from './what'

const files = import.meta.glob('./models/*.bin', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>

/** Arteries red and veins blue, as on any chart (the pulmonary ones the other way round: it's about the oxygen). */
function tint(name: string, layer: string): number | undefined {
  if (!['vessels', 'blood', 'lungs', 'liver', 'coronary'].includes(layer)) return undefined
  if (/bile/i.test(name)) return 0x93c2a4
  return /pulmonary vein|aorta|arter(y|ies)$/i.test(name) && !/pulmonary artery/i.test(name) ? 0xd48d8f : 0x7196e3
}

export async function loadAnatomy(id: string): Promise<Part[]> {
  const url = await files[`./models/${id}.bin`]()
  const buf = await (await fetch(url)).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { lo: number[]; span: number; parts: { name: string; layer: string; p: [number, number]; i: [number, number, number] }[] }
  const base = 4 + n
  return head.parts.map((x, k) => {
    const q = new Uint16Array(buf.slice(base + x.p[0], base + x.p[0] + x.p[1] * 2))
    const pos = new Float32Array(q.length)
    // (their axes are millimetres with z up and the front towards -y; here y is up and the front faces you)
    for (let i = 0; i < q.length; i += 3) {
      pos[i] = (q[i] / 65535) * 10
      pos[i + 1] = (q[i + 2] / 65535) * 10
      pos[i + 2] = (-q[i + 1] / 65535) * 10
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    const at = base + x.i[0]
    geo.setIndex(new BufferAttribute(x.i[2] === 4 ? new Uint32Array(buf.slice(at, at + x.i[1] * 4)) : new Uint16Array(buf.slice(at, at + x.i[1] * 2)), 1))
    geo.computeVertexNormals()
    return { id: `${k}`, name: x.name, layer: x.layer, what: whatIs(x.name), geo, color: tint(x.name, x.layer) }
  })
}

// Your own 3D files (GLB, glTF, OBJ, STL): each mesh becomes a part. They stay on this device and aren't saved.

import { Box3, BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import type { Model, Part } from './types'

export const OWN = /\.(glb|gltf|obj|stl)$/i
let current: Model | null = null
export const ownModel = (): Model | null => current

export async function openOwn(file: File): Promise<Model> {
  const ext = /\.(\w+)$/.exec(file.name)?.[1].toLowerCase() ?? ''
  const found: { name: string; geo: BufferGeometry; color?: number }[] = []
  const take = (root: { updateMatrixWorld(f?: boolean): void; traverse(f: (o: unknown) => void): void }): void => {
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      const geo = new BufferGeometry()
      geo.setAttribute('position', (m.geometry.attributes.position as BufferAttribute).clone())
      if (m.geometry.index) geo.setIndex(m.geometry.index.clone())
      geo.applyMatrix4(m.matrixWorld)
      geo.computeVertexNormals()
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial
      found.push({ name: (m.name || m.parent?.name || '').replace(/[_.]+/g, ' ').trim(), geo, color: mat?.color?.getHex() })
    })
  }
  if (ext === 'stl') {
    const geo = new (await import('three/examples/jsm/loaders/STLLoader.js')).STLLoader().parse(await file.arrayBuffer())
    geo.rotateX(-Math.PI / 2)
    found.push({ name: file.name.replace(/\.\w+$/, ''), geo })
  } else if (ext === 'obj') take(new (await import('three/examples/jsm/loaders/OBJLoader.js')).OBJLoader().parse(await file.text()))
  else {
    const gltf = await new (await import('three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader().parseAsync(ext === 'gltf' ? await file.text() : await file.arrayBuffer(), '').catch(() => {
      throw new Error('That file needs other files beside it (textures or data). Save it as one .glb and try again.')
    })
    take(gltf.scene)
  }
  if (!found.length) throw new Error('There’s nothing solid in that file.')
  // Scaled to about 10 across, whatever its units were.
  const box = new Box3()
  for (const f of found) box.union(new Box3().setFromBufferAttribute(f.geo.attributes.position as BufferAttribute))
  const k = 10 / (Math.max(...box.getSize(new Vector3()).toArray()) || 1)
  for (const f of found) f.geo.scale(k, k, k)
  const parts: Part[] = found.slice(0, 1500).map((f, i) => ({ id: `${i}`, name: f.name || `Part ${i + 1}`, layer: 'all', what: '', geo: f.geo, color: f.color === 0xffffff ? undefined : f.color }))
  const title = file.name.replace(/\.\w+$/, '')
  current = { id: 'own', title, group: 'How things work', about: 'Your own file', layers: [{ id: 'all', name: 'All parts', color: 0xaab8d8 }], build: async () => ({ parts: parts.map((p) => ({ ...p, geo: p.geo.clone() })) }) }
  return current
}

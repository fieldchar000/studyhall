import { useEffect, useRef } from 'react'
import { PLANT } from '@shared/garden'
import { paintPlant } from './draw'

/** A plant's picture (dim: one you haven't found). */
export function PlantArt({ id, size = 56, dim = false }: { id: string; size?: number; dim?: boolean }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c || !ref.current) return
    const k = Math.min(3, window.devicePixelRatio || 1) * size
    ref.current.width = ref.current.height = Math.round(k)
    c.setTransform(1, 0, 0, 1, k / 2, k / 2)
    paintPlant(c, PLANT[id], k * 0.78, dim)
  }, [id, size, dim])
  return <canvas ref={ref} style={{ width: size, height: size }} className="shrink-0" aria-hidden />
}

// Small soft sounds for the garden game, made on the spot (no files). Off until you turn them on, kept per device.
const KEY = 'sh-garden-sound'
let on = localStorage.getItem(KEY) === '1'
let ac: AudioContext | null = null
const last: Record<string, number> = {}
export const soundOn = (): boolean => on
export function setSound(v: boolean): void {
  on = v
  localStorage.setItem(KEY, v ? '1' : '0')
  if (v) play('level')
}
type Note = { f: number; to?: number; secs: number; vol: number; type?: OscillatorType; gap?: number }
const NOTES: Record<string, Note[]> = {
  kill: [{ f: 520, to: 300, secs: 0.07, vol: 0.025, type: 'triangle' }],
  mote: [{ f: 880, to: 1100, secs: 0.05, vol: 0.018 }],
  hurt: [{ f: 170, to: 80, secs: 0.24, vol: 0.12, type: 'triangle' }],
  boom: [{ f: 120, to: 45, secs: 0.2, vol: 0.07, type: 'triangle' }],
  freeze: [{ f: 1300, to: 700, secs: 0.25, vol: 0.03 }],
  level: [{ f: 523, secs: 0.12, vol: 0.05 }, { f: 784, secs: 0.2, vol: 0.05, gap: 0.09 }],
  win: [{ f: 523, secs: 0.16, vol: 0.06 }, { f: 659, secs: 0.16, vol: 0.06, gap: 0.13 }, { f: 784, secs: 0.4, vol: 0.06, gap: 0.26 }],
  lose: [{ f: 330, secs: 0.22, vol: 0.06 }, { f: 220, secs: 0.45, vol: 0.06, gap: 0.2 }]
}
export function play(what: string): void {
  const now = performance.now()
  if (!on || !NOTES[what] || now - (last[what] ?? 0) < 55) return
  last[what] = now
  ac ??= new AudioContext()
  if (ac.state === 'suspended') void ac.resume()
  for (const n of NOTES[what]) {
    const t = ac.currentTime + (n.gap ?? 0)
    const o = ac.createOscillator()
    const v = ac.createGain()
    o.type = n.type ?? 'sine'
    o.frequency.setValueAtTime(n.f, t)
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t + n.secs)
    v.gain.setValueAtTime(n.vol, t)
    v.gain.exponentialRampToValueAtTime(0.0001, t + n.secs)
    o.connect(v).connect(ac.destination)
    o.start(t)
    o.stop(t + n.secs + 0.02)
  }
}

// Machines that come apart: built from scratch with simple shapes, so they're free to use and share.

import type { Built, Layer, Model, Part } from './types'
import { ball, both, box, circle, donut, move, pipe, ring, rod, slab, spun, teeth, type V3 } from './shapes'

const TAU = Math.PI * 2
const C = { steel: 0xaab8d8, dark: 0x5f6f99, blue: 0x6f95e8, pale: 0xc6d5fb, brass: 0xd9bd8a, rose: 0xd69a9f, sage: 0x93c2a4, violet: 0xa79be0, glass: 0xbfd2ff }
const part = (id: string, name: string, layer: string, what: string, geo: Part['geo'], out: V3, more: Partial<Part> = {}): Part => ({ id, name, layer, what, geo, out, ...more })
const L = (id: string, name: string, color: number, clear?: number): Layer => ({ id, name, color, clear })
const around = (n: number, r: number, f: (x: number, z: number, a: number) => Part['geo']): Part['geo'] => both(...Array.from({ length: n }, (_, i) => f(Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r, (i / n) * TAU)))
/** lies a y-axis part along x / z */
const alongX: V3 = [0, 0, Math.PI / 2]
const alongZ: V3 = [Math.PI / 2, 0, 0]

const bearing = async (): Promise<Built> => {
  // (the races have a groove the balls sit in)
  const race = (flat: number, groove: number, side: 1 | -1): Part['geo'] => spun([[flat, -1], ...Array.from({ length: 13 }, (_, i): [number, number] => { const a = -1 + (i / 12) * 2; return [groove - side * (Math.cos(a * 1.15) - Math.cos(1.15)) * -0.75, a * 0.85] }), [flat, 1], [flat, -1]])
  const N = 9
  return {
    parts: [
      part('outer', 'Outer race', 'races', 'Stays still in the housing. Its groove guides the balls.', race(4.6, 3.75, -1), [0, -3.4, 0]),
      part('inner', 'Inner race', 'races', 'Grips the shaft and turns with it.', race(1.9, 2.75, 1), [0, 3.4, 0]),
      part('balls', 'Balls', 'roll', 'Roll instead of sliding, so there’s very little friction.', around(N, 3.25, (x, z) => ball(0.72, [x, 0, z], undefined, 22)), [0, 0, 0]),
      part('cage', 'Cage', 'roll', 'Keeps the balls evenly apart so they don’t rub on each other.', both(ring(3.42, 3.08, 0.14), around(N, 3.25, (x, z, a) => box(0.3, 0.75, 0.2, [Math.cos(a + TAU / N / 2) * 3.25, 0.3, Math.sin(a + TAU / N / 2) * 3.25], [0, -a - TAU / N / 2, 0]))), [0, 1.7, 0], { color: C.brass })
    ],
    run: (t, p) => {
      p('inner')?.rotation.set(0, t * 2, 0)
      for (const id of ['balls', 'cage']) p(id)?.rotation.set(0, t * 2 * (2.53 / (2.53 + 3.97)), 0)
    }
  }
}

const planetary = async (): Promise<Built> => {
  const m = 0.2
  const [S, P, R] = [12, 18, 48]
  const d = ((S + P) / 2) * m
  const spot = (a: number): V3 => [Math.cos(a) * d, 0, Math.sin(a) * d]
  const planet = (): Part['geo'] => move(slab(teeth(P, m), 1.1, [{ r: 0.45 }]), undefined, [0, Math.PI / P, 0])
  return {
    parts: [
      part('ring', 'Ring gear (48 teeth)', 'gears', 'Teeth on the inside. Held still here.', slab(circle(5.7), 1.1, [], teeth(R, m, true)), [0, -2.6, 0]),
      part('sun', 'Sun gear (12 teeth)', 'gears', 'In the middle: the motor turns this one.', both(slab(teeth(S, m), 1.1), rod(0.5, 2.4, [0, 1.6, 0])), [0, 3.2, 0], { color: C.brass }),
      ...[0, 1, 2].map((i) => part(`p${i}`, 'Planet gear (18 teeth)', 'gears', 'Rolls between the sun and the ring, and drags the carrier round.', planet(), [0, 1, 0], { at: spot((i * TAU) / 3), color: C.blue, quiz: i === 0 })),
      part('carrier', 'Carrier', 'out', 'Holds the planets. Turns five times slower than the sun (1 + 48 ÷ 12), with about five times the turning force.', both(slab(circle(3.9), 0.35), rod(0.9, 1.6, [0, -0.9, 0]), around(3, d, (x, z) => rod(0.42, 1.5, [x, 0.8, z]))), [0, -4.8, 0], { at: [0, -1, 0] })
    ],
    run: (t, p) => {
      const sun = t * 2
      const car = (sun * S) / (S + R)
      p('sun')?.rotation.set(0, -sun, 0)
      p('carrier')?.rotation.set(0, -car, 0)
      for (const i of [0, 1, 2]) {
        const a = (i * TAU) / 3 + car
        const g = p(`p${i}`)
        g?.position.set(...spot(a))
        g?.rotation.set(0, -car * (1 - R / P), 0)
      }
    }
  }
}

const engine = async (): Promise<Built> => {
  const r = 1.1
  const l = 3.6
  const y0 = -2.6
  const pin = (a: number): [number, number] => [Math.sin(a) * r, y0 + Math.cos(a) * r]
  const top = (a: number): number => y0 + r * Math.cos(a) + Math.sqrt(l * l - (r * Math.sin(a)) ** 2)
  const valve = (): Part['geo'] => both(rod(0.07, 1.9, [0, 0.95, 0], undefined, 0.07, 12), rod(0.48, 0.14, [0, 0, 0], undefined, 0.3))
  return {
    parts: [
      part('block', 'Cylinder', 'body', 'The tube the piston slides in. Cut open here.', ring(1.72, 1.45, 4.4, 2.2), [-3.2, 0, -1.6], { at: [0, 1.6, 0] }),
      part('head', 'Cylinder head', 'body', 'Closes the top and holds the valves and spark plug.', move(slab([[-1.9, -1.7], [1.9, -1.7], [1.9, 1.7], [-1.9, 1.7]], 0.5, [{ at: [-0.72, 0], r: 0.3 }, { at: [0.72, 0], r: 0.3 }]), [0, 0, 0]), [0, 2.2, 0], { at: [0, 4.1, 0], clear: 0.4 }),
      part('piston', 'Piston', 'move', 'Pushed down by the burning fuel, and back up by the crankshaft. Its rings seal the gap.', both(rod(1.4, 1.5), ...[0.5, 0.3, 0.1].map((y) => donut(1.41, 0.05, [0, y, 0], [Math.PI / 2, 0, 0]))), [0, 1.2, 0], { at: [0, top(0), 0] }),
      part('rod', 'Connecting rod', 'move', 'Turns the piston’s up-and-down into the crankshaft’s round-and-round.', both(box(0.42, l - 1.1, 0.34), move(ring(0.62, 0.36, 0.5), [0, -l / 2, 0], alongZ), move(ring(0.42, 0.22, 0.5), [0, l / 2, 0], alongZ)), [2.8, 0, 0], { at: [0, y0 + r + l / 2, 0], color: C.brass }),
      part('crank', 'Crankshaft', 'move', 'Turns twice for every four strokes. Its weights smooth out the push.', both(rod(0.36, 1.1, [0, r, 0], alongZ), ...[-0.55, 0.55].flatMap((z) => [box(0.8, r + 0.5, 0.3, [0, r / 2, z]), move(rod(1.25, 0.3, undefined, undefined, 1.25, 40), [0, -0.45, z], alongZ)]), ...[-1.45, 1.45].map((z) => rod(0.42, 1.5, [0, 0, z], alongZ))), [0, -1.8, 0], { at: [0, y0, 0], color: C.blue }),
      part('in', 'Intake valve', 'valves', 'Opens on the way down to let in air and fuel.', valve(), [-0.8, 3.8, 0], { at: [-0.72, 3.8, 0], color: C.sage }),
      part('ex', 'Exhaust valve', 'valves', 'Opens on the way up to let the burnt gas out.', valve(), [0.8, 3.8, 0], { at: [0.72, 3.8, 0], color: C.rose }),
      part('plug', 'Spark plug', 'valves', 'Lights the squeezed fuel and air.', both(rod(0.16, 0.9), rod(0.26, 0.4, [0, 0.5, 0], undefined, 0.26, 6), rod(0.11, 0.7, [0, 1, 0])), [0, 4.6, 0], { at: [0, 4.3, 0.75], color: C.pale })
    ],
    run: (t, p) => {
      const a = t * 2.4
      const [x, y] = pin(a)
      const py = top(a)
      p('crank')?.rotation.set(0, 0, -a)
      p('piston')?.position.set(0, py, 0)
      const g = p('rod')
      g?.position.set(x / 2, (y + py) / 2, 0)
      g?.rotation.set(0, 0, Math.atan2(x, py - y))
      // four strokes: intake, compression, power, exhaust
      const s = ((a / Math.PI) % 4 + 4) % 4
      const lift = (from: number): number => (s > from && s < from + 1 ? -0.42 * Math.sin((s - from) * Math.PI) : 0)
      p('in')?.position.set(-0.72, 3.8 + lift(0), 0)
      p('ex')?.position.set(0.72, 3.8 + lift(3), 0)
    }
  }
}

const brake = async (): Promise<Built> => {
  const arc = (r1: number, r2: number, h: number, half: number): Part['geo'] => { const s = Array.from({ length: 13 }, (_, i) => Math.PI / 2 - half + (i / 12) * half * 2); return slab([...s.map((a): [number, number] => [Math.cos(a) * r2, Math.sin(a) * r2]), ...s.reverse().map((a): [number, number] => [Math.cos(a) * r1, Math.sin(a) * r1])], h) }
  return {
    parts: [
      part('disc', 'Disc (rotor)', 'turn', 'Turns with the wheel. The holes help it cool.', both(slab(circle(4.5), 0.5, [{ r: 1.9 }, ...Array.from({ length: 30 }, (_, i) => ({ at: [Math.cos(i * 0.2094 * 2) * (i % 2 ? 2.9 : 3.8), Math.sin(i * 0.2094 * 2) * (i % 2 ? 2.9 : 3.8)] as [number, number], r: 0.14 }))])), [0, 0, 0]),
      part('hub', 'Hub', 'turn', 'Bolts the disc to the wheel.', both(spun([[0.7, 1.1], [2, 1.1], [2, 0.2], [2.3, 0.2], [2.3, -0.1], [0.7, -0.1], [0.7, 1.1]]), around(5, 1.4, (x, z) => rod(0.16, 1, [x, 1.5, z]))), [0, 3.4, 0], { color: C.dark }),
      part('pad1', 'Brake pad (outer)', 'squeeze', 'Rough material pressed against the disc: friction turns movement into heat.', arc(2.7, 4.3, 0.3, 0.42), [0, 1.5, 1.2], { at: [0, 0.42, 0], color: C.rose }),
      part('pad2', 'Brake pad (inner)', 'squeeze', 'Squeezes the other side. Pads wear out and get replaced.', arc(2.7, 4.3, 0.3, 0.42), [0, -1.5, 1.2], { at: [0, -0.42, 0], color: C.rose, quiz: false }),
      part('piston', 'Piston', 'squeeze', 'Brake fluid pushes this, and it pushes the pad.', rod(0.75, 0.7), [0, -3, 1.6], { at: [0, -0.95, 3.5], color: C.pale }),
      part('caliper', 'Caliper', 'body', 'Clamps over the disc and holds the pads and piston.', both(move(arc(2.6, 4.9, 0.6, 0.55), [0, 1, 0]), move(arc(2.6, 4.9, 0.9, 0.55), [0, -1.35, 0]), move(arc(4.6, 5, 2.4, 0.55), [0, -0.1, 0])), [0, 0, 4.2], { color: C.blue, clear: 0.6 })
    ],
    run: (t, p) => {
      // (slows down as the pads close, then lets go)
      const k = t % 6
      const squeeze = k > 3 && k < 5 ? Math.sin(((k - 3) / 2) * Math.PI) : 0
      const g = p('disc')
      if (g) {
        g.rotation.y += 0.05 * (1 - squeeze * 0.96)
        p('hub')?.rotation.copy(g.rotation)
      }
      p('pad1')?.position.set(0, 0.52 - squeeze * 0.1, 0)
      p('pad2')?.position.set(0, -0.52 + squeeze * 0.1, 0)
      p('piston')?.position.set(0, -1.05 + squeeze * 0.1, 3.5)
    }
  }
}

const syringe = async (): Promise<Built> => ({
  parts: [
    part('barrel', 'Barrel', 'syringe', 'The clear tube, with the scale on its side. Read the dose at the top edge of the stopper, the ring nearest the needle.', both(ring(1, 0.88, 5), ring(1, 0.3, 0.14).translate(0, -2.43, 0), slab([[-2, -0.75], [2, -0.75], [2, 0.75], [-2, 0.75]], 0.16, [{ r: 0.74 }]).translate(0, 2.5, 0)), [0, 0, 0], { at: [0, 0.2, 0], clear: 0.35, color: C.glass }),
    part('marks', 'Scale', 'syringe', 'Shows the volume. Check what each small line is worth before you draw up.', both(...Array.from({ length: 21 }, (_, i) => box(i % 5 ? 0.35 : 0.6, 0.035, 0.02, [0, -1.9 + i * 0.2, 1.01]))), [0, 0, 1.4], { color: C.pale }),
    part('stopper', 'Rubber stopper', 'syringe', 'Seals against the barrel so nothing leaks past.', both(rod(0.86, 0.5), rod(0.84, 0.22, [0, -0.34, 0], [Math.PI, 0, 0], 0.15)), [0, 3.2, 0], { at: [0, 0.3, 0], color: C.dark }),
    part('plunger', 'Plunger', 'syringe', 'Pull to draw up, push to give. Hold it by the end: keep the shaft that goes into the barrel clean.', both(box(0.9, 4.2, 0.12, [0, 2.1, 0]), box(0.12, 4.2, 0.9, [0, 2.1, 0]), rod(1, 0.16, [0, 4.25, 0])), [0, 4.6, 0], { at: [0, 0.5, 0] }),
    part('tip', 'Luer tip', 'needle', 'Where the needle locks on. Keep it sterile: don’t touch it.', both(rod(0.24, 0.9, undefined, undefined, 0.3), ring(0.5, 0.4, 0.55)), [0, -1, 0], { at: [0, -2.8, 0], color: C.glass }),
    part('hub', 'Needle hub', 'needle', 'The coloured plastic end. Its colour tells you the needle’s gauge.', both(rod(0.24, 0.9, undefined, undefined, 0.42), donut(0.42, 0.06, [0, 0.45, 0], [Math.PI / 2, 0, 0])), [0, -2.2, 0], { at: [0, -3.6, 0], color: C.blue }),
    part('needle', 'Needle (shaft and bevel)', 'needle', 'A higher gauge number means a thinner needle. The slanted tip is the bevel. Keep it sterile.', both(rod(0.06, 2.6, undefined, undefined, 0.06, 14), rod(0.005, 0.3, [0, -1.45, 0], undefined, 0.06, 14)), [0, -3, 0], { at: [0, -5.2, 0], color: C.steel }),
    part('cap', 'Needle cap', 'needle', 'Covers the needle before use. Don’t put it back on a used needle: that goes straight in the sharps bin.', both(ring(0.34, 0.27, 3.4), rod(0.34, 0.2, [0, -1.75, 0], undefined, 0.34)), [0, -6.2, 0], { at: [0, -5.4, 0], clear: 0.3, color: C.pale })
  ],
  run: (t, p) => {
    const y = 1.1 - Math.cos(t * 0.9) * 1.1
    p('plunger')?.position.set(0, 0.5 - 2.1 + y, 0)
    p('stopper')?.position.set(0, 0.3 - 2.1 + y, 0)
  }
})

const pump = async (): Promise<Built> => {
  const spiral = (off: number): [number, number][] => Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * TAU; const r = 3.1 + (i / 60) * 1.3 + off; return [Math.cos(a) * r, -Math.sin(a) * r] })
  const vane = (a: number): Part['geo'] => { const pts = Array.from({ length: 8 }, (_, i): V3 => { const r = 0.9 + (i / 7) * 1.8; const th = a - (i / 7) * 0.95; return [Math.cos(th) * r, 0, Math.sin(th) * r] }); return both(...pts.slice(1).map((q, i) => { const o = pts[i]; return box(Math.hypot(q[0] - o[0], q[2] - o[2]) + 0.05, 0.8, 0.13, [(q[0] + o[0]) / 2, 0.45, (q[2] + o[2]) / 2], [0, -Math.atan2(q[2] - o[2], q[0] - o[0]), 0]) })) }
  return {
    parts: [
      part('case', 'Volute casing', 'body', 'A spiral that widens: it slows the water and turns its speed into pressure.', both(slab(spiral(0.3), 1.5, [], spiral(0)), slab(spiral(0.3), 0.25).translate(0, -0.85, 0)), [0, -2, 0], { clear: 0.55 }),
      part('outlet', 'Outlet', 'body', 'Water leaves here at higher pressure.', move(ring(0.75, 0.55, 2.4), [4.05, 0, 1.3], alongZ), [1.6, 0, 1.8], { color: C.sage }),
      part('impeller', 'Impeller', 'turn', 'Spins and throws water outwards. Its blades curve backwards.', both(rod(2.75, 0.14), rod(0.75, 1, [0, 0.45, 0]), ...Array.from({ length: 6 }, (_, i) => vane((i / 6) * TAU))), [0, 1, 0], { at: [0, -0.45, 0], color: C.brass }),
      part('shaft', 'Shaft', 'turn', 'Connects the motor to the impeller.', rod(0.32, 3.4), [0, -4.4, 0], { at: [0, -2.2, 0], color: C.dark }),
      part('seal', 'Shaft seal', 'body', 'Stops water leaking out along the shaft.', ring(0.62, 0.34, 0.4), [0, -3.2, 0], { at: [0, -1.25, 0], color: C.rose }),
      part('cover', 'Cover and inlet', 'body', 'Water is drawn in here, at the centre of the impeller.', both(slab(spiral(0.3), 0.22, [{ r: 0.9 }]), ring(1.1, 0.9, 1.6).translate(0, 0.8, 0)), [0, 3.4, 0], { at: [0, 0.9, 0], clear: 0.35 })
    ],
    run: (t, p) => {
      p('impeller')?.rotation.set(0, t * 4, 0)
      p('shaft')?.rotation.set(0, t * 4, 0)
    }
  }
}

const valve = async (): Promise<Built> => ({
  parts: [
    part('body', 'Body', 'body', 'The pipe section that holds everything. Cut open here.', move(both(ring(2.3, 2, 3.4, 1.9), ...[-1, 1].map((s) => ring(1.6, 1.05, 2, 1.9).translate(0, s * 2.6, 0))), undefined, alongX), [0, -2.6, 0], { clear: 0.6 }),
    part('ball', 'Ball', 'move', 'Has a hole through it. Lined up with the pipe: open. Turned a quarter: shut.', both(move(spun([[1.02, -1.6], ...Array.from({ length: 21 }, (_, i): [number, number] => { const a = -1 + (i / 20) * 2; return [Math.max(1.02, Math.cos(a) * 1.9), Math.sin(a) * 1.9] }), [1.02, 1.6], [1.02, -1.6]]), undefined, alongX)), [0, 0, 0], { color: C.brass }),
    part('seat', 'Seats', 'body', 'Soft rings that press on the ball so it seals.', both(...[-1, 1].map((s) => move(donut(1.25, 0.2), [s * 1.5, 0, 0], [0, Math.PI / 2, 0]))), [0, 0, 3.2], { color: C.pale }),
    part('stem', 'Stem', 'move', 'Turns the ball when you turn the handle.', rod(0.32, 2.2), [0, 2.4, 0], { at: [0, 2.6, 0], color: C.dark }),
    part('pack', 'Packing', 'body', 'Stops leaks around the stem.', ring(0.7, 0.34, 0.6), [0, 1.3, 0], { at: [0, 2.5, 0], color: C.rose }),
    part('handle', 'Handle', 'move', 'In line with the pipe means open; across it means shut.', both(box(4.6, 0.24, 0.7, [1.9, 0, 0]), rod(0.6, 0.3)), [0, 4, 0], { at: [0, 3.8, 0], color: C.blue })
  ],
  run: (t, p) => {
    const k = (1 - Math.cos(t * 0.9)) / 2
    for (const id of ['ball', 'stem', 'handle']) p(id)?.rotation.set(0, (k * Math.PI) / 2, 0)
  }
})

const lock = async (): Promise<Built> => {
  const cuts = [0.5, 0.95, 0.3, 0.75, 0.55]
  const x = (i: number): number => -2 + i
  // (key pins are as long as the key's cut is deep: with the right key every top lines up with the plug's edge)
  const len = (i: number): number => 0.75 + cuts[i]
  const key: [number, number][] = [[3.1, -0.35], [-2.9, -0.35], [-2.9, 0.1], ...cuts.flatMap((c, i): [number, number][] => [[x(i) - 0.32, 0.85], [x(i) - 0.1, 0.95 - c], [x(i) + 0.1, 0.95 - c], [x(i) + 0.32, 0.85]]), [3.1, 0.85]]
  return {
    parts: [
      part('shell', 'Housing', 'body', 'Fixed in the door. The driver pins and springs sit in its top.', both(move(ring(2.35, 1.72, 6, 2.4), undefined, alongX), box(6, 0.2, 1.1, [0, 4.5, -0.1]), box(6, 2.4, 0.16, [0, 3.3, -0.6])), [0, 0, -3.4], { clear: 0.5 }),
      part('plug', 'Plug', 'turn', 'The part that turns with the key. It can only turn when every gap lines up with its edge.', move(ring(1.7, 1.45, 6, 2.4), undefined, alongX), [0, -2.6, 0], { color: C.brass, clear: 0.6 }),
      part('kpins', 'Key pins', 'pins', 'Different lengths. They rest on the key.', both(...cuts.map((_, i) => both(rod(0.2, len(i) - 0.2, [x(i), 1.7 - (len(i) - 0.2) / 2, 0]), rod(0.04, 0.2, [x(i), 1.7 - len(i) + 0.1, 0], undefined, 0.2)))), [0, 1, 0], { color: C.rose }),
      part('dpins', 'Driver pins', 'pins', 'Pushed down by the springs. Without the right key they stick into the plug and stop it turning.', both(...cuts.map((_, i) => rod(0.2, 0.9, [x(i), 2.18, 0]))), [0, 2.4, 0], { color: C.blue }),
      part('springs', 'Springs', 'pins', 'Push the pins down.', both(...cuts.map((_, i) => pipe(Array.from({ length: 33 }, (_, k): V3 => [x(i) + Math.cos(k * 0.98) * 0.17, 2.68 + k * 0.052, Math.sin(k * 0.98) * 0.17]), 0.03, false, 130))), [0, 3.8, 0]),
      part('key', 'Key', 'turn', 'Its cuts lift each pin to exactly the right height.', both(move(slab(key, 0.22), undefined, [-Math.PI / 2, 0, 0]), move(slab(circle(1.2), 0.26, [{ at: [0.4, 0], r: 0.3 }]), [4.1, 0.25, 0], [-Math.PI / 2, 0, 0])), [4.6, 0, 0], { color: C.pale })
    ],
    run: (t, p) => {
      // (the plug, its key pins and the key turn; the driver pins stay above the gap)
      const k = Math.max(0, Math.sin(t * 0.9)) * 0.9
      for (const id of ['plug', 'kpins', 'key']) p(id)?.rotation.set(k, 0, 0)
    }
  }
}

const motor = async (): Promise<Built> => ({
  parts: [
    part('bell', 'Rotor bell', 'turn', 'The outside spins, carrying the magnets and the shaft.', both(ring(4.3, 4.05, 3, 1.7), ring(4.3, 2.6, 0.25).translate(0, 1.6, 0), ring(1.2, 0.4, 0.25).translate(0, 1.6, 0), around(4, 1.9, (x, z, a) => box(1.6, 0.25, 0.5, [x, 1.6, z], [0, -a, 0]))), [0, 3.4, 0], { clear: 0.65 }),
    part('mag', 'Permanent magnets', 'turn', '14 magnets, north and south in turn. The coils push and pull on them.', around(14, 3.9, (x, z, a) => box(0.25, 2.4, 1.45, [x, 0, z], [0, -a, 0])), [0, 1.9, 0], { color: C.rose }),
    part('stator', 'Stator', 'still', 'Steel arms that don’t move. They guide the magnetic field from the coils.', both(ring(1.6, 1.1, 2), around(12, 2.4, (x, z, a) => box(1.8, 2, 0.34, [x, 0, z], [0, -a, 0])), around(12, 3.4, (x, z, a) => box(0.3, 2, 1.35, [x, 0, z], [0, -a, 0]))), [0, -0.6, 0]),
    part('coils', 'Copper windings', 'still', 'Three sets of coils, switched on in turn by the controller. That makes the field go round.', around(12, 2.45, (x, z, a) => both(...[-0.5, -0.17, 0.17, 0.5].map((o) => move(both(box(0.26, 0.16, 0.85, [o, 1.08, 0]), box(0.26, 0.16, 0.85, [o, -1.08, 0]), box(0.26, 2.2, 0.16, [o, 0, 0.34]), box(0.26, 2.2, 0.16, [o, 0, -0.34])), [x, 0, z], [0, -a, 0])))), [0, -2, 0], { color: C.brass }),
    part('shaft', 'Shaft', 'turn', 'Turns whatever the motor drives.', rod(0.38, 6), [0, 5, 0], { at: [0, 0.6, 0], color: C.dark }),
    part('bear', 'Bearings', 'still', 'Let the shaft spin freely inside the stator.', both(ring(1.05, 0.42, 0.5).translate(0, 0.7, 0), ring(1.05, 0.42, 0.5).translate(0, -0.7, 0)), [0, -3.2, 0], { color: C.pale }),
    part('base', 'Base', 'still', 'Screws down to the frame.', both(spun([[1, 0.1], [3.4, 0.1], [3.4, -0.15], [1, -0.15], [1, 0.1]]), around(4, 2.7, (x, z) => rod(0.22, 0.5, [x, -0.1, z]))), [0, -4.6, 0], { at: [0, -1.9, 0], color: C.blue })
  ],
  run: (t, p) => {
    for (const id of ['bell', 'mag', 'shaft']) p(id)?.rotation.set(0, t * 3, 0)
  }
})

const joint = async (): Promise<Built> => {
  const BEND = 0.5
  const fork = (): Part['geo'] => both(rod(0.6, 3, [0, -3.1, 0]), box(3.1, 0.6, 1.1, [0, -1.7, 0]), ...[-1, 1].map((s) => both(box(0.5, 1.9, 1.1, [s * 1.3, -0.8, 0]), move(rod(0.55, 0.5), [s * 1.3, 0, 0], alongX))))
  return {
    parts: [
      part('a', 'Driving fork', 'forks', 'Turned by the engine side.', fork(), [0, -2.6, 0]),
      part('cross', 'Cross (spider)', 'mid', 'Joins the two forks at right angles, so the shafts can meet at an angle.', both(rod(0.3, 3.4, undefined, alongX), rod(0.3, 3.4, undefined, alongZ), ball(0.55)), [0, 0, 0], { color: C.brass }),
      part('caps', 'Bearing caps', 'mid', 'Needle bearings that let the cross swivel in the forks.', both(...[-1, 1].flatMap((s) => [move(rod(0.44, 0.5), [s * 1.55, 0, 0], alongX), move(rod(0.44, 0.5), [0, 0, s * 1.55], alongZ)])), [0, 0, 2.6], { color: C.pale }),
      part('b', 'Driven fork', 'forks', 'Passes the turning on at an angle. It speeds up and slows down a little each turn, so drive shafts use two joints.', move(fork(), undefined, [Math.PI, Math.PI / 2, 0]), [0, 2.6, 0], { color: C.blue, turn: [0, 0, 0] })
    ],
    run: (t, p) => {
      const a = t * 1.6
      p('a')?.rotation.set(0, a, 0)
      // the driven side turns about its own, tilted line; the joint sets how far
      const b = Math.atan2(Math.sin(a), Math.cos(a) * Math.cos(BEND))
      const g = p('b')
      if (g) {
        g.rotation.order = 'ZYX'
        g.rotation.set(0, b, -BEND)
      }
      for (const id of ['cross', 'caps']) {
        const c = p(id)
        if (!c) continue
        // one arm follows the driving fork; the other leans to meet the driven one
        const lean = Math.atan(Math.tan(BEND) * Math.sin(a))
        c.rotation.order = 'YXZ'
        c.rotation.set(lean, a, 0)
      }
    }
  }
}

export const MACHINES: Model[] = [
  { id: 'syringe', title: 'Syringe and needle', group: 'How things work', about: 'Every part, and which ones stay sterile.', layers: [L('syringe', 'Syringe', C.blue), L('needle', 'Needle', C.steel)], words: /syringe|injection|parenteral|medication admin/i, build: syringe, runs: 'Draw up' },
  { id: 'engine', title: 'Piston engine', group: 'How things work', about: 'One cylinder, four strokes.', layers: [L('body', 'Body', C.steel), L('move', 'Moving parts', C.pale), L('valves', 'Valves and spark', C.sage)], build: engine, runs: 'Run' },
  { id: 'planetary', title: 'Planetary gearbox', group: 'How things work', about: 'A lot of gearing in a small space.', layers: [L('gears', 'Gears', C.steel), L('out', 'Output', C.violet)], build: planetary, runs: 'Run' },
  { id: 'bearing', title: 'Ball bearing', group: 'How things work', about: 'How wheels turn with almost no friction.', layers: [L('races', 'Races', C.steel), L('roll', 'Rolling parts', C.blue)], build: bearing, runs: 'Run' },
  { id: 'motor', title: 'Brushless motor', group: 'How things work', about: 'The kind in drones, fans and e-bikes.', layers: [L('turn', 'Turns', C.steel), L('still', 'Stays still', C.dark)], build: motor, runs: 'Run' },
  { id: 'brake', title: 'Disc brake', group: 'How things work', about: 'How squeezing stops a wheel.', layers: [L('turn', 'Turns', C.steel), L('squeeze', 'Squeezes', C.rose), L('body', 'Caliper', C.blue)], build: brake, runs: 'Brake' },
  { id: 'pump', title: 'Centrifugal pump', group: 'How things work', about: 'Moves water by throwing it outwards.', layers: [L('body', 'Body', C.steel), L('turn', 'Turns', C.brass)], build: pump, runs: 'Run' },
  { id: 'ball-valve', title: 'Ball valve', group: 'How things work', about: 'Open or shut in a quarter turn.', layers: [L('body', 'Body', C.steel), L('move', 'Moving parts', C.brass)], build: valve, runs: 'Open and shut' },
  { id: 'lock', title: 'Pin tumbler lock', group: 'How things work', about: 'Why only the right key turns.', layers: [L('body', 'Housing', C.steel), L('turn', 'Turns', C.brass), L('pins', 'Pins and springs', C.blue)], build: lock, runs: 'Turn key' },
  { id: 'joint', title: 'Universal joint', group: 'How things work', about: 'Turning round a corner.', layers: [L('forks', 'Forks', C.steel), L('mid', 'Middle', C.brass)], build: joint, runs: 'Run' }
]

// Cells, atoms and molecules: drawn from simple shapes, as a textbook diagram would be (not to scale).

import type { Built, Layer, Model, Part } from './types'
import { ball, both, box, donut, move, pill, pipe, ring, rod, scatter, shell, type V3 } from './shapes'

const TAU = Math.PI * 2
const C = { blue: 0x6f95e8, pale: 0xb9cdfb, deep: 0x3d5fb8, rose: 0xd69a9f, sand: 0xe0c49a, sage: 0x93c2a4, violet: 0xa79be0, teal: 0x7cc4cf, grey: 0x9aa6c4, white: 0xe9eefc }
const part = (id: string, name: string, layer: string, what: string, geo: Part['geo'], more: Partial<Part> = {}): Part => ({ id, name, layer, what, geo, ...more })
const sheets = (n: number, r: number, gap: number, arc: number, h: number, at: V3, turn: V3): Part['geo'] => both(...Array.from({ length: n }, (_, i) => move(ring(r + i * gap, r + i * gap - 0.1, h, TAU - arc), at, turn)))
const mito = (at: V3, turn: V3): Part['geo'] => both(pill(0.42, 0.9, at, turn), ...[-0.5, -0.17, 0.17, 0.5].map((y) => move(move(donut(0.43, 0.05, [0, y, 0], [Math.PI / 2, 0, 0]), [0, 0, 0], turn), at)))

const ORGANELLES = (plant: boolean): Part[] => [
  part('nucleus', 'Nucleus', 'control', 'Holds the DNA and controls what the cell makes.', shell(1.7, 1.9), { at: plant ? [2.6, 1.8, 0] : [0.4, 0.3, 0] }),
  part('nucleolus', 'Nucleolus', 'control', 'Builds the parts of ribosomes, inside the nucleus.', ball(0.6), { at: plant ? [2.6, 1.8, 0] : [0.4, 0.3, 0], color: C.violet }),
  part('rer', 'Rough ER', 'make', 'Folded sheets dotted with ribosomes: make and fold proteins for export and for membranes.', sheets(4, 2.05, 0.3, 3, 1.9, [0, 0, 0], [0, 0, 0]), { at: plant ? [2.6, 1.8, 0] : [0.4, 0.3, 0] }),
  part('ser', 'Smooth ER', 'make', 'Tubes without ribosomes: make lipids and steroids, and break down drugs in liver cells.', both(pipe([[-1, 0, 0], [-0.4, 0.5, 0.2], [0.2, 0, 0], [0.8, 0.5, -0.2], [1.3, 0, 0]], 0.13), pipe([[-0.9, -0.45, 0.3], [-0.2, 0, 0.5], [0.4, -0.5, 0.3], [1.1, -0.1, 0.2]], 0.13)), { at: plant ? [3.1, -1.1, 0.6] : [2.7, 1.9, 0.4] }),
  part('golgi', 'Golgi apparatus', 'make', 'Sorts, finishes and packs proteins and lipids, then sends them where they’re needed.', sheets(5, 1.1, 0.27, 1.9, 0.9, [0, 0, 0], [Math.PI / 2, 0, 0.5]), { at: plant ? [-0.2, -3, 0.4] : [-2.5, -1.9, 0.5] }),
  part('mito', 'Mitochondria', 'energy', 'Aerobic respiration happens here: they make most of the cell’s ATP.', plant ? both(mito([0, 0, 0], [0, 0, 0.9]), mito([-6, 0.5, 0.4], [0.5, 0, 0.2])) : both(mito([0, 0, 0], [0, 0, 1]), mito([-5.4, 3.9, 0.3], [0.4, 0, 0.5]), mito([-1.2, 5.3, -0.4], [0, 0.4, 1.4])), { at: plant ? [3.2, -3, 0.4] : [2.5, -2.4, 0.5] }),
  part('ribo', 'Ribosomes', 'make', 'Read mRNA and join amino acids into proteins. Found free in the cytoplasm and on the rough ER.', both(...scatter(46, 7).map(([x, y, z]) => ball(0.09, plant ? [x * 4.3, y * 4.2, z * 1.6] : [x * 4, y * 4, z * 1.7], undefined, 8))))
]
const LAYERS = (energy: string): Layer[] => [
  { id: 'edge', name: 'Edge of the cell', color: C.blue, clear: 0.28 },
  { id: 'control', name: 'Control', color: C.pale },
  { id: 'make', name: 'Make and pack', color: C.teal },
  { id: 'energy', name: energy, color: C.rose },
  { id: 'tidy', name: 'Store and clean up', color: C.sand }
]

const animal = async (): Promise<Built> => ({
  parts: [
    part('membrane', 'Cell membrane', 'edge', 'A double layer of phospholipids that decides what gets in and out.', shell(5, 2.5)),
    ...ORGANELLES(false),
    part('lyso', 'Lysosomes', 'tidy', 'Bags of enzymes that digest worn-out parts and swallowed bacteria.', both(ball(0.42), ball(0.36, [-4.3, 1.9, 0.4]), ball(0.34, [1.6, 2.6, 0.5])), { at: [1.9, -3.3, 0.7], color: C.sand }),
    part('vesicle', 'Vesicles', 'tidy', 'Small bubbles of membrane that carry things around the cell and out of it.', both(...scatter(9, 31).map(([x, y, z]) => ball(0.2, [x * 1.5, y * 1.2, z * 0.8], undefined, 14))), { at: [-3.3, -3, 0.5], color: C.violet }),
    part('centriole', 'Centrioles', 'control', 'A pair of tiny barrels that help organise the spindle when the cell divides.', both(...[0, 1].flatMap((k) => Array.from({ length: 9 }, (_, i) => move(rod(0.07, 0.9, [Math.cos((i / 9) * TAU) * 0.28, 0, Math.sin((i / 9) * TAU) * 0.28], undefined, 0.07, 8), k ? [0.75, 0, 0] : [0, 0, 0], k ? [0, 0, Math.PI / 2] : [0, 0, 0])))), { at: [-2.2, 1, 0.8] })
  ]
})
const wall = (w: number, h: number, d: number, t: number): Part['geo'] => both(box(w, t, d, [0, h / 2, 0]), box(w, t, d, [0, -h / 2, 0]), box(t, h, d, [w / 2, 0, 0]), box(t, h, d, [-w / 2, 0, 0]), box(w, h, t, [0, 0, -d / 2]))
const plant = async (): Promise<Built> => ({
  parts: [
    part('wall', 'Cell wall', 'edge', 'Stiff cellulose outside the membrane: holds the cell’s shape and stops it bursting. Animal cells have none.', wall(10.4, 9.8, 4.6, 0.35), { color: C.sage, clear: 0.55, out: [-2.4, 0, -1.4] }),
    part('membrane', 'Cell membrane', 'edge', 'Just inside the wall: decides what gets in and out.', wall(9.7, 9.1, 4, 0.14)),
    ...ORGANELLES(true),
    part('vacuole', 'Large vacuole', 'tidy', 'Full of cell sap. Pushes outwards to keep the plant firm.', ball(2.5, undefined, [1, 1.35, 0.6], 36), { at: [-1.6, 0.6, -0.2], color: C.teal, clear: 0.5 }),
    part('chloro', 'Chloroplasts', 'energy', 'Photosynthesis happens here: light, water and carbon dioxide become glucose and oxygen.', both(...([[0, 0, 0], [-7.3, -0.3, 0.3], [-4.4, 0.6, 0.6], [-0.4, 7.4, 0.2], [-7.2, 7.5, 0.2]] as V3[]).map((p, i) => both(ball(0.75, p, [1, 0.55, 0.6]), ...[-0.3, 0, 0.3].map((x) => rod(0.14, 0.5, [p[0] + x, p[1] + (i % 2 ? 0.12 : 0.08), p[2] + 0.35], [Math.PI / 2, 0, 0], 0.14, 12))))), { at: [3.6, -3.8, 0.6], color: C.sage })
  ]
})
const bacterium = async (): Promise<Built> => {
  const open = (r: number, h: number): Part['geo'] => move(both(ring(r, r - 0.08, h, 2), move(shell(r, 2, 'top'), [0, h / 2, 0]), move(shell(r, 2, 'bottom'), [0, -h / 2, 0])), undefined, [0, 0, Math.PI / 2])
  return {
    parts: [
      part('capsule', 'Capsule', 'edge', 'A slimy coat on some bacteria. Hides them from immune cells.', open(2.5, 5), { clear: 0.16 }),
      part('wall', 'Cell wall', 'edge', 'Made of peptidoglycan. Penicillin works by stopping it being built.', open(2.25, 5), { color: C.sage, clear: 0.3 }),
      part('membrane', 'Cell membrane', 'edge', 'Controls what gets in and out. Respiration happens here, as there are no mitochondria.', open(2.02, 5), { color: C.blue, clear: 0.35 }),
      part('dna', 'Nucleoid (DNA)', 'control', 'One loop of DNA, loose in the cell: there’s no nucleus.', pipe(Array.from({ length: 46 }, (_, i): V3 => [Math.sin(i * 0.42) * 2.1, Math.sin(i * 1.7) * 0.75, Math.cos(i * 2.3) * 0.65]), 0.07, true, 380), { color: C.pale }),
      part('plasmid', 'Plasmid', 'control', 'A small extra ring of DNA. Can carry antibiotic resistance and be passed to other bacteria.', both(donut(0.34, 0.06), donut(0.28, 0.06, [-5.6, 0.2, 0.2], [0.8, 0.4, 0])), { at: [2.9, 0.5, 0.6], color: C.rose }),
      part('ribo', 'Ribosomes', 'make', 'Make proteins. They’re the smaller 70S kind, which is why some antibiotics hit them and not ours.', both(...scatter(70, 11).map(([x, y, z]) => ball(0.08, [x * 3.9, y * 1.6, z * 1.5], undefined, 8)))),
      part('pili', 'Pili', 'move', 'Short hairs for sticking to surfaces. Some pass DNA to another bacterium.', both(...Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, x = ((i * 0.37) % 1) * 5.4 - 2.7; return rod(0.035, 1, [x, Math.cos(a) * 2.95, Math.sin(a) * 2.95], [a, 0, 0], 0.02, 6) }))),
      part('flagellum', 'Flagellum', 'move', 'A tail that spins like a propeller to push the cell along.', pipe(Array.from({ length: 26 }, (_, i): V3 => [-4.8 - i * 0.22, Math.sin(i * 0.75) * 0.5 * Math.min(1, i / 5), Math.cos(i * 0.75) * 0.5 * Math.min(1, i / 5)]), 0.09))
    ]
  }
}
const neuron = async (): Promise<Built> => {
  const branch = (a: number, len: number, seed: number): Part['geo'] => {
    const tip = (t: number, off: number): V3 => [-3.4 + Math.cos(a + off) * (0.9 + t * len), Math.sin(a + off) * (0.9 + t * len), Math.sin(seed + t * 3) * 0.5]
    return both(pipe([tip(0, 0), tip(0.5, 0.04), tip(1, 0.1)], 0.13), pipe([tip(0.45, 0.03), tip(0.8, 0.25), tip(1.15, 0.34)], 0.08), pipe([tip(0.6, 0.03), tip(0.95, -0.16), tip(1.25, -0.24)], 0.07))
  }
  return {
    parts: [
      part('soma', 'Cell body (soma)', 'body', 'Holds the nucleus and adds up the signals coming in.', shell(1.15, 1.7), { at: [-3.4, 0, 0] }),
      part('nucleus', 'Nucleus', 'body', 'Holds the DNA.', ball(0.5), { at: [-3.4, 0, 0], color: C.pale }),
      part('dend', 'Dendrites', 'in', 'Branches that receive signals from other neurons.', both(...[1.1, 1.8, 2.5, 3.14, 3.8, 4.5, 5.15].map((a, i) => branch(a, 1.5 + (i % 3) * 0.3, i)))),
      part('hillock', 'Axon hillock', 'out', 'Where the action potential starts, if enough signal arrives.', rod(0.42, 0.9, undefined, [0, 0, -Math.PI / 2], 0.17), { at: [-2, 0, 0], color: C.rose }),
      part('axon', 'Axon', 'out', 'Carries the action potential away from the cell body.', rod(0.15, 6.4, undefined, [0, 0, Math.PI / 2]), { at: [1.6, 0, 0] }),
      part('myelin', 'Myelin sheath', 'cover', 'Fatty wrapping that makes the signal jump and travel faster. Damaged in multiple sclerosis.', both(...[0, 1, 2, 3].map((i) => pill(0.42, 0.75, [-0.55 + i * 1.5, 0, 0], [0, 0, Math.PI / 2])))),
      part('node', 'Nodes of Ranvier', 'out', 'Gaps in the myelin where the signal is boosted.', both(...[0, 1, 2].map((i) => donut(0.2, 0.08, [0.2 + i * 1.5, 0, 0], [0, Math.PI / 2, 0]))), { color: C.sand, out: [0, -0.6, 0] }),
      part('term', 'Axon terminals', 'out', 'Release neurotransmitters into the synapse to reach the next cell.', both(...[-1.3, -0.5, 0.4, 1.25].map((y, i) => both(pipe([[4.7, 0, 0], [5.2, y * 0.6, (i % 2) * 0.4 - 0.2], [5.8, y, (i % 2) * 0.6 - 0.3]], 0.09), ball(0.22, [5.9, y, (i % 2) * 0.6 - 0.3])))), { color: C.teal })
    ]
  }
}
const membrane = async (): Promise<Built> => {
  const spots: [number, number][] = []
  for (let x = -5; x <= 5; x += 0.72) for (let z = -2; z <= 2; z += 0.72) spots.push([x + (Math.round(z / 0.72) % 2) * 0.3, z])
  const free = spots.filter(([x]) => Math.abs(x + 2.6) > 0.95 && Math.abs(x - 1.9) > 0.9)
  const heads = (y: number): Part['geo'] => both(...free.map(([x, z]) => ball(0.31, [x, y, z], undefined, 14)))
  return {
    parts: [
      part('heads1', 'Phospholipid heads (outside)', 'lipid', 'Hydrophilic: they like water, so they face it.', heads(1.5), { out: [0, 2.2, 0] }),
      part('heads2', 'Phospholipid heads (inside)', 'lipid', 'Hydrophilic: they face the water inside the cell.', heads(-1.5), { out: [0, -2.2, 0] }),
      part('tails', 'Fatty acid tails', 'tails', 'Hydrophobic: they hide from water in the middle, so charged things can’t slip through.', both(...free.flatMap(([x, z]) => [1, -1].flatMap((s) => [-0.11, 0.11].map((o) => rod(0.045, 1.15, [x + o, s * 0.68, z], undefined, 0.045, 6)))))),
      part('channel', 'Channel protein', 'protein', 'A water-filled tunnel: lets chosen ions through, down their concentration gradient.', ring(0.85, 0.36, 4.1, 1.5), { at: [-2.6, 0, 0] }),
      part('carrier', 'Carrier protein', 'protein', 'Changes shape to move one thing across. With ATP it can pump against the gradient, like the sodium-potassium pump.', both(ball(0.85, [0, 0.85, 0], [0.8, 1.25, 0.9]), ball(0.85, [0, -0.85, 0], [0.8, 1.25, 0.9])), { at: [1.9, 0, 0], color: C.rose }),
      part('chol', 'Cholesterol', 'tails', 'Sits between the tails: keeps the membrane from getting too runny or too stiff.', both(...[-4.2, -0.6, 0.6, 3.6].map((x, i) => pill(0.16, 0.7, [x, i % 2 ? 0.7 : -0.7, 0.35]))), { color: C.sand }),
      part('sugar', 'Glycoprotein', 'protein', 'Protein with a sugar chain outside: how cells recognise each other. Blood groups are sugars like these.', both(...Array.from({ length: 6 }, (_, i) => ball(0.19, [Math.sin(i) * 0.3, 2.35 + i * 0.33, Math.cos(i * 1.4) * 0.2], undefined, 12)), ball(0.17, [0.55, 3.3, 0.1]), ball(0.17, [0.8, 3.6, 0.15])), { at: [1.9, 0, 0], color: C.teal, out: [0, 1.6, 0] })
    ]
  }
}
const dna = async (): Promise<Built> => {
  const N = 21
  const at = (i: number, off: number, r: number): V3 => [Math.cos(i * 0.6 + off) * r, (i - (N - 1) / 2) * 0.5, Math.sin(i * 0.6 + off) * r]
  const GAP = 2.4 // (the two strands aren't opposite each other: that makes the major and minor grooves)
  const strand = (off: number): Part['geo'] => both(pipe(Array.from({ length: N }, (_, i) => at(i, off, 2.1)), 0.17, false, 160), ...Array.from({ length: N }, (_, i) => ball(0.27, at(i, off, 2.1), undefined, 12)))
  const SEQ = 'ATGCCGTAAGCTTCGGATCCA'
  const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' }
  const half = (i: number, off: number): Part['geo'] => {
    const a = at(i, 0, 2)
    const b = at(i, GAP, 2)
    const from = off ? b : a
    const mid: V3 = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]
    const end: V3 = [from[0] + (mid[0] - from[0]) * 0.95, a[1], from[2] + (mid[2] - from[2]) * 0.95]
    return pipe([from, [(from[0] + end[0]) / 2, a[1], (from[2] + end[2]) / 2], end], 0.15, false, 2)
  }
  const base = (L: string): Part['geo'] => both(...[...SEQ].flatMap((c, i) => [...(c === L ? [half(i, 0)] : []), ...(PAIR[c] === L ? [half(i, 1)] : [])]))
  return {
    parts: [
      part('s1', 'Sugar-phosphate backbone (1)', 'back', 'Alternating deoxyribose sugar and phosphate. Runs 5′ to 3′.', strand(0)),
      part('s2', 'Sugar-phosphate backbone (2)', 'back', 'The other strand, running the opposite way: they’re antiparallel.', strand(GAP), { color: C.deep }),
      part('A', 'Adenine', 'bases', 'Pairs with thymine, by two hydrogen bonds.', base('A'), { color: C.rose }),
      part('T', 'Thymine', 'bases', 'Pairs with adenine, by two hydrogen bonds. RNA uses uracil instead.', base('T'), { color: C.sand }),
      part('G', 'Guanine', 'bases', 'Pairs with cytosine, by three hydrogen bonds.', base('G'), { color: C.sage }),
      part('C', 'Cytosine', 'bases', 'Pairs with guanine, by three hydrogen bonds.', base('C'), { color: C.violet })
    ]
  }
}

// ---------- Atoms ----------
const EL: [string, string, number][] = [['H', 'Hydrogen', 0], ['He', 'Helium', 2], ['Li', 'Lithium', 4], ['Be', 'Beryllium', 5], ['B', 'Boron', 6], ['C', 'Carbon', 6], ['N', 'Nitrogen', 7], ['O', 'Oxygen', 8], ['F', 'Fluorine', 10], ['Ne', 'Neon', 10], ['Na', 'Sodium', 12], ['Mg', 'Magnesium', 12], ['Al', 'Aluminium', 14], ['Si', 'Silicon', 14], ['P', 'Phosphorus', 16], ['S', 'Sulfur', 16], ['Cl', 'Chlorine', 18], ['Ar', 'Argon', 22], ['K', 'Potassium', 20], ['Ca', 'Calcium', 20]]
const shells = (z: number): number[] => [2, 8, 8, 2].reduce<number[]>((a, max) => { const left = z - a.reduce((x, y) => x + y, 0); return left > 0 ? [...a, Math.min(max, left)] : a }, [])
const atom = async (sym = 'C'): Promise<Built> => {
  const z = Math.max(1, EL.findIndex((e) => e[0] === sym) + 1)
  const [, name, neutrons] = EL[z - 1]
  // (packed into a ball: evenly turned, from the middle out)
  const all = z + neutrons
  const spots = Array.from({ length: all }, (_, i): V3 => {
    const r = all === 1 ? 0 : 0.31 * Math.cbrt(all) * Math.cbrt((i + 0.6) / all)
    const y = 1 - (2 * ((i * 0.618034) % 1))
    const a = i * 2.39996 * 1.7
    const s = Math.sqrt(1 - y * y)
    return [Math.cos(a) * s * r, y * r, Math.sin(a) * s * r]
  })
  const isP = spots.map((_, i) => Math.floor(((i + 1) * z) / spots.length) > Math.floor((i * z) / spots.length))
  const sh = shells(z)
  const R = (i: number): number => 2 + i * 1.05
  const pick = (want: boolean): V3[] => spots.filter((_, i) => isP[i] === want)
  return {
    parts: [
      part('p', `Protons (${z})`, 'nucleus', `Positive. ${name} always has ${z}: that number is what makes it ${name.toLowerCase()}.`, both(...pick(true).map((p) => ball(0.3, p, undefined, 16))), { color: C.rose }),
      ...(neutrons ? [part('n', `Neutrons (${neutrons})`, 'nucleus', `No charge. The most common ${name.toLowerCase()} atom has ${neutrons}; other numbers are other isotopes.`, both(...pick(false).map((p) => ball(0.3, p, undefined, 16))), { color: C.grey })] : []),
      ...sh.flatMap((e, i) => [
        part(`ring${i}`, `Shell ${i + 1}`, 'shells', i === sh.length - 1 ? `The outer shell, with ${e} electron${e > 1 ? 's' : ''}. These take part in bonding.` : `An inner shell, with ${e} electrons.`, donut(R(i), 0.025, undefined, [Math.PI / 2, 0, 0]), { quiz: false, out: [0, 0, 0] }),
        part(`e${i}`, `Electrons in shell ${i + 1} (${e})`, 'shells', i === sh.length - 1 && (e === 8 || (z === 2 && e === 2)) ? 'A full outer shell: it hardly reacts.' : 'Negative, and far lighter than protons.', both(...Array.from({ length: e }, (_, k) => ball(0.17, [Math.cos((k / e) * TAU) * R(i), 0, Math.sin((k / e) * TAU) * R(i)], undefined, 14))), { color: C.blue, out: [0, 0, 0] })
      ])
    ],
    run: (t, p) => sh.forEach((_, i) => p(`e${i}`)?.rotation.set(0, t * (1.1 - i * 0.2), 0))
  }
}

// ---------- Molecules: atoms at their real bond angles and (relative) lengths ----------
type Atom = [string, V3]
const LOOK: Record<string, [string, number, number]> = { H: ['Hydrogen', 0.62, C.white], C: ['Carbon', 0.95, 0x59658a], N: ['Nitrogen', 0.92, C.blue], O: ['Oxygen', 0.9, C.rose], Na: ['Sodium ion', 0.75, C.violet], Cl: ['Chloride ion', 1.15, C.sage] }
const S = 2.2 // one ångström
const dir = (theta: number, phi: number, r: number): V3 => [r * Math.sin(theta) * Math.cos(phi) * S, r * Math.cos(theta) * S, r * Math.sin(theta) * Math.sin(phi) * S]
const TET = Math.acos(-1 / 3)
const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const down = (p: V3): V3 => [p[0], -p[1], p[2]]
const MOL: Record<string, { name: string; about: Record<string, string>; atoms: Atom[]; bonds: [number, number, number?][] }> = {
  water: { name: 'Water (H₂O)', about: { O: 'Pulls the shared electrons towards itself, so this side is slightly negative.', H: 'Slightly positive, so it’s drawn to the oxygen of the next water: a hydrogen bond. The angle is 104.5°.' }, atoms: [['O', [0, 0.5, 0]], ['H', plus([0, 0.5, 0], down(dir((52.25 * Math.PI) / 180, 0, 0.96)))], ['H', plus([0, 0.5, 0], down(dir((52.25 * Math.PI) / 180, Math.PI, 0.96)))]], bonds: [[0, 1], [0, 2]] },
  co2: { name: 'Carbon dioxide (CO₂)', about: { C: 'In the middle, with a double bond to each oxygen.', O: 'One at each end, in a straight line (180°), so the pulls cancel out.' }, atoms: [['C', [0, 0, 0]], ['O', [1.16 * S, 0, 0]], ['O', [-1.16 * S, 0, 0]]], bonds: [[0, 1, 2], [0, 2, 2]] },
  oxygen: { name: 'Oxygen (O₂)', about: { O: 'Two atoms sharing two pairs of electrons: a double bond.' }, atoms: [['O', [0.604 * S, 0, 0]], ['O', [-0.604 * S, 0, 0]]], bonds: [[0, 1, 2]] },
  ammonia: { name: 'Ammonia (NH₃)', about: { N: 'Has a spare pair of electrons on top, which can pick up an H⁺. That’s why ammonia is a base.', H: 'Three of them, pushed down by the spare pair (about 107°).' }, atoms: [['N', [0, 0.4, 0]], ...[0, 1, 2].map((i): Atom => ['H', plus([0, 0.4, 0], down(dir(1.19, (i * TAU) / 3, 1.01)))])], bonds: [[0, 1], [0, 2], [0, 3]] },
  methane: { name: 'Methane (CH₄)', about: { C: 'Makes four single bonds, as far apart as they can get (109.5°): a tetrahedron.', H: 'Four of them, all the same.' }, atoms: [['C', [0, 0, 0]], ['H', dir(0, 0, 1.09)], ...[0, 1, 2].map((i): Atom => ['H', dir(TET, (i * TAU) / 3, 1.09)])], bonds: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  ethanol: {
    name: 'Ethanol (C₂H₅OH)',
    about: { C: 'Two carbons: the part that mixes with fats.', O: 'The –OH group: the part that mixes with water.', H: 'Five on the carbons, one on the oxygen.' },
    atoms: (() => {
      const up = (i: number, r: number, from: V3): Atom => ['H', plus(from, dir(Math.PI - TET, (i * TAU) / 3 + Math.PI, r))]
      const c1: V3 = [0, -0.77 * S, 0]
      const c2: V3 = [0, 0.77 * S, 0]
      const o = plus(c2, dir(Math.PI - TET, 0, 1.43))
      return [['C', c1], ['C', c2], ['O', o], ['H', plus(o, dir(0.25, Math.PI, 0.97))], ['H', plus(c2, dir(Math.PI - TET, TAU / 3, 1.09))], ['H', plus(c2, dir(Math.PI - TET, (2 * TAU) / 3, 1.09))], ...[0, 1, 2].map((i): Atom => ['H', plus(c1, down(up(i, 1.09, [0, 0, 0])[1]))])]
    })(),
    bonds: [[0, 1], [1, 2], [2, 3], [1, 4], [1, 5], [0, 6], [0, 7], [0, 8]]
  },
  salt: { name: 'Table salt (NaCl)', about: { Na: 'Lost one electron, so it’s positive.', Cl: 'Gained one electron, so it’s negative. Each ion is surrounded by six of the other kind.' }, atoms: [0, 1, 2].flatMap((x) => [0, 1, 2].flatMap((y) => [0, 1, 2].map((z): Atom => [(x + y + z) % 2 ? 'Na' : 'Cl', [(x - 1) * 2.5, (y - 1) * 2.5, (z - 1) * 2.5]]))), bonds: [] }
}
const stick = (a: V3, b: V3, off: number): Part['geo'] => pipe([plus(a, [0, 0, off]), plus([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0, 0, off]), plus(b, [0, 0, off])], 0.13, false, 2)
const molecule = async (id = 'water'): Promise<Built> => {
  const m = MOL[id] ?? MOL.water
  const bonds = m.bonds.flatMap(([a, b, k = 1]) => (k === 2 ? [-0.24, 0.24] : [0]).map((o) => stick(m.atoms[a][1], m.atoms[b][1], o)))
  return {
    parts: [
      ...[...new Set(m.atoms.map((a) => a[0]))].map((e) => part(e, LOOK[e][0], 'atoms', m.about[e] ?? '', both(...m.atoms.filter((a) => a[0] === e).map((a) => ball(LOOK[e][1] * (id === 'salt' ? 0.95 : 1), a[1], undefined, 28))), { color: LOOK[e][2] })),
      ...(bonds.length ? [part('bonds', 'Covalent bonds', 'bonds', m.bonds.some((b) => b[2] === 2) ? 'Shared pairs of electrons. Two sticks side by side are a double bond.' : 'Each stick is one shared pair of electrons.', both(...bonds), { out: [0, 0, 0] })] : [])
    ]
  }
}

export const SCIENCE: Model[] = [
  { id: 'animal-cell', title: 'Animal cell', group: 'Cells and chemistry', about: 'Cut open so you can see in.', layers: LAYERS('Energy'), words: /\bcells?\b|organelle|cytolog/i, build: animal },
  { id: 'plant-cell', title: 'Plant cell', group: 'Cells and chemistry', about: 'What a plant cell has that ours don’t.', layers: LAYERS('Energy'), words: /plant cell|photosynth|chloroplast/i, build: plant },
  { id: 'bacterium', title: 'Bacterium', group: 'Cells and chemistry', about: 'And where antibiotics hit it.', layers: [{ id: 'edge', name: 'Coats', color: C.violet, clear: 0.3 }, { id: 'control', name: 'DNA', color: C.pale }, { id: 'make', name: 'Ribosomes', color: C.teal }, { id: 'move', name: 'Move and stick', color: C.sand }], words: /bacteri|microb|antibiotic|infection/i, build: bacterium },
  { id: 'neuron', title: 'Neuron', group: 'Cells and chemistry', about: 'How a nerve cell receives and sends a signal.', layers: [{ id: 'in', name: 'Receives', color: C.violet }, { id: 'body', name: 'Cell body', color: C.blue }, { id: 'out', name: 'Sends', color: C.pale }, { id: 'cover', name: 'Myelin', color: C.grey, clear: 0.45 }], words: /neuron|nerv(e|ous)|synap|action potential/i, build: neuron },
  { id: 'membrane', title: 'Cell membrane', group: 'Cells and chemistry', about: 'The wall that chooses what gets through.', layers: [{ id: 'lipid', name: 'Heads', color: C.blue }, { id: 'tails', name: 'Tails', color: C.grey }, { id: 'protein', name: 'Proteins', color: C.violet }], words: /membrane|osmosis|diffusion|transport/i, build: membrane },
  { id: 'dna', title: 'DNA', group: 'Cells and chemistry', about: 'The double helix and its base pairs.', layers: [{ id: 'back', name: 'Backbones', color: C.blue }, { id: 'bases', name: 'Bases', color: C.sand }], words: /\bdna\b|genetic|\bgenes?\b|protein synthesis|transcription/i, build: dna },
  { id: 'atom', title: 'Atoms', group: 'Cells and chemistry', about: 'The first 20 elements, shell by shell.', layers: [{ id: 'nucleus', name: 'Nucleus', color: C.rose }, { id: 'shells', name: 'Shells', color: C.blue }], words: /\batoms?\b|periodic table|\bions?\b/i, choice: { label: 'Element', values: EL.map(([s, n], i) => ({ id: s, name: `${i + 1}. ${n} (${s})` })) }, build: (c) => atom(c ?? 'C'), runs: 'Spin electrons', note: 'Shells are a simple picture: real electrons are spread out in clouds, and the nucleus is far smaller than this.' },
  { id: 'molecule', title: 'Molecules', group: 'Cells and chemistry', about: 'Water, oxygen, salt and more, at their real angles.', layers: [{ id: 'atoms', name: 'Atoms', color: C.blue }, { id: 'bonds', name: 'Bonds', color: C.grey }], words: /molecul|chemical bond|covalent/i, choice: { label: 'Molecule', values: Object.entries(MOL).map(([id, m]) => ({ id, name: m.name })) }, build: molecule }
]

// Everything the 3D explorer can open, and which weeks each one belongs to.

import type { Built, Layer, Model, Sim } from './types'
import { SCIENCE } from './science'
import { MACHINES } from './cad'

export const ANATOMY_CREDIT = 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International'
export const PHET_CREDIT = 'Simulation by PhET Interactive Simulations, University of Colorado Boulder, licensed under CC BY 4.0 (https://phet.colorado.edu)'

const anatomy = (id: string) => async (): Promise<Built> => ({ parts: await (await import('./load')).loadAnatomy(id) })
const L = (id: string, name: string, color: number, more: Partial<Layer> = {}): Layer => ({ id, name, color, ...more })
const BONE = 0xd5d9ea
const ART = 0xd48d8f
const VEIN = 0x7196e3
const body = (id: string, title: string, about: string, words: RegExp, layers: Layer[], note?: string): Model => ({ id, title, group: 'Body', about, words, layers, note, build: anatomy(id) })

const BODY: Model[] = [
  body('heart', 'Heart', 'Chambers, valves and the arteries that feed it.', /\bheart|cardiac|cardiovasc|coronary|circulatory/i, [
    L('walls', 'Walls', 0xc98f9a, { clear: 0.55 }), L('chambers', 'Spaces inside', 0x8ea3da, { clear: 0.35, off: true }), L('valves', 'Valves', 0xf0dcc0), L('inside', 'Papillary muscles', 0xb97a87), L('coronary', 'Its own vessels', ART), L('vessels', 'Great vessels', VEIN, { clear: 0.8 })
  ]),
  body('vessels', 'Blood vessels', 'The main arteries and veins, head to toe.', /blood vessel|circulat|vascular|arter(y|ies)|\bveins?\b|blood pressure|venepuncture|cannula/i, [L('arteries', 'Arteries', ART), L('veins', 'Veins', VEIN), L('heart', 'Spaces in the heart', 0xb497c9, { clear: 0.6 }), L('lungs', 'To and from the lungs', 0xa79be0)]),
  body('breathing', 'Airways', 'Voice box, windpipe and the branches inside the lungs.', /respirat|breath|lungs?\b|airway|pulmonary|ventilation|oxygen therapy/i, [L('voice', 'Voice box', 0xe0c49a), L('airway', 'Windpipe', 0xb9cdfb), L('tree', 'Bronchial trees', 0x8fb0f2), L('blood', 'Blood vessels', ART, { off: true }), L('muscle', 'Diaphragm', 0xc98f9a, { clear: 0.6 })], 'The outer surface of the lungs isn’t in this free set, so you see the airways inside them.'),
  body('brain', 'Brain', 'Lobes, deep parts and brainstem.', /\bbrain|cerebr|neuro(logical|anatomy)|nervous system|stroke|cortex/i, [
    L('frontal', 'Frontal lobe', 0x8fb0f2), L('parietal', 'Parietal lobe', 0xa79be0), L('temporal', 'Temporal lobe', 0x93c2a4), L('occipital', 'Occipital lobe', 0xd6a6b0), L('deep', 'Deep parts', 0xe0c49a), L('cerebellum', 'Cerebellum', 0x7cc4cf), L('stem', 'Brainstem', 0xc6d0ea), L('ventricles', 'Ventricles', 0x6f95e8, { clear: 0.6 }), L('nerves', 'Optic nerves', 0xf0dcc0)
  ]),
  body('eye', 'Eye', 'The left eye, with the muscles that move it.', /\beyes?\b|vision|ophthal|special senses|sensory system/i, [L('wall', 'Coats of the eye', 0xc6d0ea, { clear: 0.5 }), L('inside', 'Inside', 0x8fb0f2, { clear: 0.75 }), L('nerve', 'Optic nerve', 0xe0c49a), L('muscles', 'Eye muscles', 0xc98f9a), L('gland', 'Tear gland', 0x93c2a4)]),
  body('digestion', 'Digestive system', 'Mouth to rectum, with the pancreas and gallbladder.', /digest|gastro|\bgut\b|stomach|intestin|bowel|liver|hepat|pancrea|nutrition/i, [L('mouth', 'Mouth', 0xd6a6b0), L('upper', 'Oesophagus and stomach', 0xc98f9a), L('small', 'Small intestine', 0xe0c49a), L('large', 'Large intestine', 0xa79be0, { clear: 0.85 }), L('helpers', 'Pancreas and gallbladder', 0x93c2a4), L('liver', 'Inside the liver', VEIN)], 'The outer surface of the liver and the sigmoid colon aren’t in this free set. The liver shows as the vessels and ducts inside it.'),
  body('kidneys', 'Urinary system', 'Kidneys, ureters and bladder, with their blood supply.', /kidney|renal|urin|\bfluid balance|electrolyte|catheter/i, [L('urinary', 'Urinary system', 0xe0c49a), L('glands', 'Adrenal glands', 0x93c2a4), L('blood', 'Blood vessels', ART, { clear: 0.8 })], 'From a male body, like the whole set.'),
  body('skeleton', 'Skeleton', 'Every bone, head to toe.', /skelet|\bbones?\b|fracture|musculoskeletal|orthop/i, [L('skull', 'Skull', BONE), L('spine', 'Spine', 0xb9cdfb), L('discs', 'Discs', 0x7cc4cf), L('chest', 'Ribs and breastbone', BONE), L('cartilage', 'Cartilage', 0x8fb0f2), L('arm', 'Shoulders and arms', BONE), L('hand', 'Hands', 0xe0d3bd), L('leg', 'Hips and legs', BONE), L('foot', 'Feet', 0xe0d3bd)]),
  body('muscles', 'Muscles', 'The muscles you can see and feel, and many under them.', /muscle|muscular|musculoskeletal|mobility|im injection|intramuscular/i, [L('neck', 'Neck', 0xd6a6b0), L('chest', 'Chest', 0xc98f9a), L('belly', 'Belly', 0xd0a07f), L('back', 'Back', 0xb98aa8), L('arm', 'Arms', 0xc98f9a), L('hip', 'Hips', 0xb98aa8), L('leg', 'Legs', 0xc98f9a)], 'A few muscles, such as the face, latissimus dorsi and rectus abdominis, aren’t in this free set.'),
  body('skull', 'Skull and teeth', 'Each bone of the head, pulled apart.', /\bskull|crani|\bteeth|dental|oral (care|hygiene)/i, [L('vault', 'Top and sides', BONE), L('base', 'Base', 0xe0c49a), L('face', 'Face and jaw', 0xb9cdfb), L('teeth', 'Teeth', 0xf1f3fb), L('neck', 'Hyoid and top of the neck', 0x9aa6c4)]),
  body('hand', 'Hand and wrist', 'The left hand, bone by bone.', /\bhand (bones|anatomy)|\bwrist|carpal/i, [L('wrist', 'Wrist', 0xe0c49a), L('palm', 'Palm', 0xb9cdfb), L('fingers', 'Fingers', BONE), L('forearm', 'Forearm', 0x9aa6c4)]),
  body('foot', 'Foot and ankle', 'The left foot, bone by bone.', /\bfoot\b|\bfeet\b|ankle|tarsal/i, [L('heel', 'Heel and midfoot', 0xe0c49a), L('arch', 'Arch', 0xb9cdfb), L('toes', 'Toes', BONE), L('leg', 'Shin bones', 0x9aa6c4)])
]
export const MODELS: Model[] = [...BODY, ...SCIENCE, ...MACHINES]
export const modelById = (id: string): Model | undefined => MODELS.find((m) => m.id === id)

// PhET's own pages, at the last versions published under CC BY 4.0 (before 29 March 2026). They need the internet.
const S = (id: string, title: string, about: string, version: string, words: RegExp): Sim => ({ id, title, about, version, words })
export const SIMS: Sim[] = [
  S('circuit-construction-kit-dc', 'Circuits', 'Build a circuit from batteries, bulbs and wires.', '1.4.4', /circuit|electric/i),
  S('forces-and-motion-basics', 'Forces and motion', 'Push, pull and friction.', '2.6.2', /\bforces?\b|friction|biomechanic|body mechanics/i),
  S('membrane-transport', 'Membrane transport', 'Watch molecules cross the cell membrane.', '1.0.4', /membrane|osmosis|transport/i),
  S('diffusion', 'Diffusion', 'Two gases mixing, and what speeds it up.', '1.1.6', /diffusion|gas exchange/i),
  S('neuron', 'Neuron signals', 'Fire a neuron and follow the ions.', '1.1.35', /neuron|action potential|nervous/i),
  S('gene-expression-essentials', 'Gene expression', 'From gene to protein.', '1.0.35', /\bdna\b|\bgenes?\b|protein synthesis|transcription/i),
  S('ph-scale', 'pH scale', 'Is it an acid or a base? Dilute it and see.', '1.7.4', /\bph\b|acid|\bbases?\b|buffer/i),
  S('acid-base-solutions', 'Acids and bases', 'Strong, weak, and what’s in the water.', '1.3.13', /acid|buffer/i),
  S('concentration', 'Concentration', 'Add, dilute and evaporate a solution.', '1.8.4', /concentration|dilut|solution|drug calc|dosage/i),
  S('gas-properties', 'Gases', 'Pressure, volume and temperature.', '1.1.8', /gas (law|propert)|pressure and volume|boyle/i),
  S('states-of-matter', 'States of matter', 'Solid, liquid and gas, up close.', '1.2.21', /states of matter|solid|liquid/i),
  S('molecule-shapes', 'Molecule shapes', 'Why molecules bend the way they do.', '1.6.18', /molecul/i),
  S('build-an-atom', 'Build an atom', 'Protons, neutrons and electrons.', '1.8.5', /\batoms?\b|\bions?\b/i),
  S('color-vision', 'Colour vision', 'How the eye and brain make colour.', '1.3.5', /colou?r vision|\beye|vision/i)
]
export const simUrl = (s: Sim): string => `https://phet.colorado.edu/sims/html/${s.id}/${s.version}/${s.id}_en.html`

/** The models and simulations that go with a week (its title and the names of its files). */
export function forWeek(text: string, limit = 4): { id: string; title: string; sim: boolean }[] {
  if (!text.trim()) return []
  const t = text.replace(/[_-]+/g, ' ')
  return [...MODELS.filter((m) => m.words?.test(t)).map((m) => ({ id: m.id, title: m.title, sim: false })), ...SIMS.filter((s) => s.words.test(t)).map((s) => ({ id: `sim:${s.id}`, title: s.title, sim: true }))].slice(0, limit)
}

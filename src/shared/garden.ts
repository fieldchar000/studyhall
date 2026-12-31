// The garden game's rules, with no screen or database in them: the plants, the odds, and what studying earns.
// You fly a small ship and guard your planet; your plants attack by themselves. Everything is earned by studying
// (main/garden.ts works it out from your quizzes and focus sessions); nothing can be bought.

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic'
export const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']
export const RARITY: Record<Rarity, { name: string; odds: number; color: string }> = {
  common: { name: 'Common', odds: 55, color: '#a9b6d6' },
  uncommon: { name: 'Uncommon', odds: 27, color: '#93c4b4' },
  rare: { name: 'Rare', odds: 12, color: '#8fb0f2' },
  epic: { name: 'Epic', odds: 4.8, color: '#b7a3ea' },
  legendary: { name: 'Legendary', odds: 1, color: '#e6c98a' },
  mythic: { name: 'Mythic', odds: 0.2, color: '#eab0c0' }
}
/** Bad luck runs out: an Epic or better at least every 25 seeds, a Legendary or better every 120. */
export const PITY = { epic: 25, legendary: 120 }

/** How a plant fights (game/engine.ts has one routine for each). */
export type Attack =
  | 'shoot' | 'homing' | 'aura' | 'orbit' | 'spore' | 'trail' | 'bounce' | 'arc' | 'boomerang' | 'turret' | 'wall' | 'chain' | 'beam' | 'shield'
  | 'push' | 'rain' | 'pool' | 'heal' | 'echo' | 'boost' | 'decoy' | 'nova' | 'lance' | 'revive' | 'wave' | 'swallow' | 'execute' | 'hole'
export type Element = 'thorn' | 'frost' | 'poison' | 'fire' | 'shock' | 'blast' | 'light'
export type Form = 'vine' | 'pod' | 'lily' | 'trap' | 'bloom' | 'fern' | 'cactus' | 'orchid' | 'shroom' | 'reed'
export type Plant = {
  id: string
  name: string
  rarity: Rarity
  form: Form
  /** 0–360; drawn soft, never neon */
  hue: number
  attack: Attack
  el: Element
  dmg: number
  /** seconds between attacks */
  every: number
  /** what the attack's numbers mean depends on the attack */
  n?: number
  r?: number
  secs?: number
  pierce?: number
  does: string
}
const p = (id: string, name: string, rarity: Rarity, form: Form, hue: number, attack: Attack, el: Element, dmg: number, every: number, does: string, more: Partial<Plant> = {}): Plant => ({ id, name, rarity, form, hue, attack, el, dmg, every, does, ...more })
export const PLANTS: Plant[] = [
  p('thornvine', 'Thorn vine', 'common', 'vine', 150, 'shoot', 'thorn', 11, 0.6, 'Shoots thorns straight at the nearest enemy.'),
  p('twinreed', 'Twin reed', 'common', 'reed', 185, 'shoot', 'thorn', 7, 0.65, 'Fires up and down at the same time.', { n: -2 }),
  p('pepperbud', 'Pepper bud', 'common', 'pod', 15, 'shoot', 'fire', 7, 0.95, 'A short burst of five hot seeds. Best up close.', { n: 5, secs: 0.38 }),
  p('dewdrop', 'Dewdrop', 'common', 'bloom', 205, 'homing', 'light', 14, 0.75, 'Slow drops that follow enemies.', { n: 1 }),
  p('mossring', 'Moss ring', 'common', 'fern', 125, 'aura', 'thorn', 6, 0.42, 'Hurts everything close to your ship.', { r: 78 }),
  p('seedwheel', 'Seed wheel', 'common', 'pod', 45, 'orbit', 'thorn', 8, 0, 'Three seeds circle you and hit what they touch.', { n: 3, r: 62 }),
  p('puffball', 'Puffball', 'common', 'shroom', 260, 'spore', 'blast', 19, 1.5, 'Drops a puffball that bursts when touched.', { n: 1, r: 52 }),
  p('embergrass', 'Ember grass', 'common', 'reed', 25, 'trail', 'fire', 9, 0.16, 'Leaves a burning trail where you fly.', { secs: 1.7, r: 19 }),
  p('pebblecactus', 'Pebble cactus', 'common', 'cactus', 95, 'bounce', 'thorn', 9, 1.15, 'A pebble that bounces between three enemies.', { n: 3 }),
  p('willowwhip', 'Willow whip', 'common', 'vine', 80, 'arc', 'thorn', 11, 0.95, 'Whips a wide arc in front of you.', { r: 112 }),
  p('snapleaf', 'Snapleaf', 'common', 'fern', 165, 'boomerang', 'thorn', 10, 1.15, 'A leaf that flies out and comes back.', { pierce: 99 }),
  p('rootling', 'Rootling', 'common', 'cactus', 60, 'turret', 'thorn', 9, 3.2, 'Plants a sprout that shoots for a while.', { n: 1, secs: 6 }),
  p('frostfern', 'Frost fern', 'common', 'fern', 200, 'shoot', 'frost', 9, 0.62, 'Cold darts that slow what they hit.'),
  p('nettle', 'Nettle', 'common', 'reed', 110, 'shoot', 'poison', 8, 0.6, 'Stings that keep hurting afterwards.'),

  p('bramblegate', 'Bramble gate', 'uncommon', 'vine', 135, 'wall', 'thorn', 14, 5, 'Grows a thorn wall that guards the planet.', { secs: 5 }),
  p('stormreed', 'Storm reed', 'uncommon', 'reed', 225, 'chain', 'shock', 11, 1.15, 'Lightning that jumps between three enemies.', { n: 3 }),
  p('sunpetal', 'Sun petal', 'uncommon', 'bloom', 42, 'beam', 'fire', 55, 1.7, 'Holds a warm beam on one enemy.', { secs: 1.1 }),
  p('bubblecap', 'Bubble cap', 'uncommon', 'shroom', 195, 'shield', 'light', 0, 9, 'Blocks one hit, then grows back.'),
  p('gustflower', 'Gust flower', 'uncommon', 'bloom', 175, 'push', 'light', 15, 2.3, 'A gust that shoves enemies away.', { r: 135 }),
  p('twinmoon', 'Twin moon', 'uncommon', 'orchid', 235, 'orbit', 'light', 21, 0, 'Two heavy moons on a wide, slow orbit.', { n: 2, r: 108 }),
  p('starfall', 'Starfall', 'uncommon', 'lily', 50, 'rain', 'light', 14, 1.6, 'Small stars drop on enemies anywhere.', { n: 3, r: 30 }),
  p('inkroot', 'Ink root', 'uncommon', 'cactus', 275, 'pool', 'poison', 6, 3.1, 'Pools of ink that slow and sting.', { r: 62, secs: 4 }),
  p('honeybell', 'Honey bell', 'uncommon', 'lily', 38, 'heal', 'light', 0, 5, 'Slowly mends the planet, and sometimes you.'),
  p('glasspine', 'Glass pine', 'uncommon', 'fern', 190, 'shoot', 'thorn', 36, 1.35, 'One long needle that goes through everyone.', { pierce: 99, n: 1, secs: 2 }),

  p('sporepod', 'Spore pod', 'rare', 'pod', 285, 'spore', 'blast', 24, 1.6, 'Pods that set each other off in a chain.', { n: 2, r: 70 }),
  p('frostorchid', 'Frost orchid', 'rare', 'orchid', 205, 'nova', 'frost', 18, 3.4, 'A cold ring that freezes what’s near.', { r: 140, secs: 1.3 }),
  p('splitseed', 'Split seed', 'rare', 'pod', 70, 'shoot', 'thorn', 17, 0.85, 'Shots that split into six when they land.', { n: 6 }),
  p('mirrorfern', 'Mirror fern', 'rare', 'fern', 250, 'echo', 'light', 0, 1.1, 'Copies the attack of the plant in your first slot.'),
  p('beaconbloom', 'Beacon bloom', 'rare', 'bloom', 55, 'boost', 'light', 0, 0, 'Your other plants attack a third faster.'),
  p('lurelantern', 'Lure lantern', 'rare', 'lily', 30, 'decoy', 'blast', 46, 6.2, 'A lantern enemies chase. Then it bursts.', { r: 105, secs: 3 }),
  p('thunderroot', 'Thunder root', 'rare', 'cactus', 215, 'chain', 'shock', 13, 1.15, 'Lightning through seven enemies. Spreads poison.', { n: 7 }),

  p('frostlily', 'Frost lily', 'epic', 'lily', 210, 'nova', 'frost', 21, 4.4, 'Freezes a huge ring solid. Blasts shatter frozen enemies.', { r: 235, secs: 2.4 }),
  p('solarlance', 'Solar lance', 'epic', 'bloom', 35, 'lance', 'fire', 42, 3.4, 'A long lance of light that sweeps the field.', { secs: 1.5 }),
  p('swarmhive', 'Swarm hive', 'epic', 'pod', 48, 'homing', 'poison', 9, 1.05, 'Six bees at a time, each hunting its own enemy.', { n: 6 }),
  p('phoenixfern', 'Phoenix fern', 'epic', 'fern', 12, 'revive', 'fire', 22, 0.14, 'Burning trail, and brings you back once a run.', { secs: 2.1, r: 24 }),
  p('tidecaller', 'Tide caller', 'epic', 'orchid', 190, 'wave', 'frost', 32, 5, 'A wave rolls out from the planet over everything.'),

  p('flytrap', 'Great flytrap', 'legendary', 'trap', 340, 'swallow', 'blast', 80, 3.3, 'Swallows a big enemy whole and spits it back as a bomb.', { r: 105 }),
  p('worldroot', 'World root', 'legendary', 'cactus', 145, 'turret', 'thorn', 15, 5, 'Three great sprouts that keep the field covered.', { n: 3, secs: 7 }),
  p('eclipse', 'Eclipse bloom', 'legendary', 'orchid', 265, 'execute', 'light', 48, 6.5, 'Darkens the field: weak enemies vanish, the rest are hurt.'),

  p('blackhole', 'Black-hole flower', 'mythic', 'orchid', 300, 'hole', 'blast', 95, 6.5, 'Pulls the whole screen to one point, then collapses it.', { r: 300, secs: 2.3 })
]
export const PLANT: Record<string, Plant> = Object.fromEntries(PLANTS.map((x) => [x.id, x]))
export const COMBOS = [
  { name: 'Shatter', how: 'Frost, then a blast: frozen enemies break and throw ice.' },
  { name: 'Flare', how: 'Poison, then fire: the poison catches and burns those nearby.' },
  { name: 'Spread', how: 'Poison, then lightning: every enemy the lightning reaches is poisoned.' }
]

export const TEAM = 4
export const RUNS_A_DAY = 5
export const MAX_LEVEL = 30
/** Light (right answers) to go from this level to the next. */
export const growCost = (level: number): number => 2 + level
/** Damage for a level and how many extra copies you've found (up to five count). */
export const power = (level: number, copies: number): number => (1 + 0.12 * (level - 1)) * (1 + 0.15 * Math.min(5, Math.max(0, copies - 1)))

export type Owned = { lv: number; n: number }
export type GardenState = {
  v: 1
  /** studying before this doesn't count */
  since: string
  owned: Record<string, Owned>
  team: string[]
  stage: number
  /** the rest is what's been used or given; what studying earned is worked out each time */
  runsUsed: number
  seedsUsed: number
  lightUsed: number
  seedsGiven: number
  runsGiven: number
  pity: { epic: number; legendary: number }
  day: { date: string; runs: number }
  run: { id: string; kind: 'stage' | 'exam'; stage: number; exam?: string } | null
  exams: string[]
  visit: string
  best: number
}
export const newGarden = (now: string): GardenState => ({
  v: 1,
  since: now,
  owned: { thornvine: { lv: 1, n: 1 } },
  team: ['thornvine'],
  stage: 1,
  runsUsed: 0,
  seedsUsed: 0,
  lightUsed: 0,
  seedsGiven: 3,
  runsGiven: 2,
  pity: { epic: 0, legendary: 0 },
  day: { date: '', runs: 0 },
  run: null,
  exams: [],
  visit: now,
  best: 0
})

/** One seed: the plant, by the odds, with the bad-luck guarantee. rnd: 0 to 1, twice. */
export function openSeed(pity: GardenState['pity'], rnd: () => number): { id: string; pity: GardenState['pity'] } {
  let roll = rnd() * 100
  let rarity: Rarity = 'common'
  for (const r of [...RARITIES].reverse()) {
    if (roll < RARITY[r].odds) {
      rarity = r
      break
    }
    roll -= RARITY[r].odds
  }
  const at = (r: Rarity): number => RARITIES.indexOf(r)
  if (pity.legendary + 1 >= PITY.legendary && at(rarity) < at('legendary')) rarity = 'legendary'
  else if (pity.epic + 1 >= PITY.epic && at(rarity) < at('epic')) rarity = 'epic'
  const pool = PLANTS.filter((x) => x.rarity === rarity)
  return { id: pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))].id, pity: { epic: at(rarity) >= at('epic') ? 0 : pity.epic + 1, legendary: at(rarity) >= at('legendary') ? 0 : pity.legendary + 1 } }
}

// ---------- What studying earns ----------

export type Studied = { quizzes: { size: string; score: number; max: number }[]; focusMin: number[] }
/** A quick quiz: 1 run and 1 seed. A longer quiz: 2 and 2. Every 25 minutes of focus: 2 runs and 1 seed. Each right answer: 1 light.
 *  (A quiz with under a third right earns its light, no run.) */
export function earned(s: Studied): { runs: number; seeds: number; light: number } {
  const out = { runs: 0, seeds: 0, light: 0 }
  for (const q of s.quizzes) {
    out.light += q.score
    if (!q.max || q.score / q.max < 1 / 3) continue
    out.runs += q.size === 'micro' ? 1 : 2
    out.seeds += q.size === 'micro' ? 1 : 2
  }
  for (const m of s.focusMin) {
    const n = Math.min(4, Math.floor((m + 0.5) / 25))
    out.runs += n * 2
    out.seeds += n
  }
  return { ...out, light: Math.floor(out.light) }
}

// ---------- Where you fight ----------

export const ZONES = ['Home orbit', 'The Pale Reef', 'Quiet Belt', 'Glass Nebula', 'Ashen Drift', 'The Deep Garden', 'Frozen Gate', 'Lantern Sea', 'The Hollow', 'Far Bloom']
/** Stages go in fours: three waves, then the zone's boss. */
export const zoneOf = (stage: number): { zone: number; name: string; wave: number; boss: boolean } => {
  const zone = Math.floor((stage - 1) / 4)
  const again = Math.floor(zone / ZONES.length)
  return { zone, name: ZONES[zone % ZONES.length] + (again ? ` ${again + 1}` : ''), wave: ((stage - 1) % 4) + 1, boss: stage % 4 === 0 }
}
export type RunSetup = { id: string; kind: 'stage' | 'exam'; stage: number; team: { id: string; power: number }[]; boss: { name: string; hp: number } | null }
export type GardenView = {
  state: GardenState
  runs: number
  seeds: number
  light: number
  runsToday: number
  exam: { id: string; title: string; module: string; days: number; right: number; hp: number } | null
  /** since you last looked in: hours your plants kept watch, and the seeds they found */
  away: { hours: number; seeds: number } | null
}

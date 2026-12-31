// The garden: a small action game you can only play by studying. Quizzes and focus sessions earn runs and seeds, right
// answers earn the light that grows plants. Rules: shared/garden.ts; the fight: game/engine.ts; the save: main/garden.ts.

import { useEffect, useRef, useState } from 'react'
import { COMBOS, growCost, MAX_LEVEL, PITY, PLANT, PLANTS, power, RARITIES, RARITY, RUNS_A_DAY, TEAM, zoneOf, type GardenView, type RunSetup } from '@shared/garden'
import { Icon, Modal } from '@/components/ui'
import { api, useLive } from '@/lib/data'
import { navigate } from '@/lib/nav'
import { GardenRun } from '@/game/GardenRun'
import { PlantArt } from '@/game/PlantArt'
import { setSound, soundOn } from '@/game/sound'

const clean = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
const s = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

export function GardenPage(): React.JSX.Element {
  const [away, setAway] = useState<GardenView['away']>(null)
  const { data: live, reload } = useLive(['game_state', 'paper_attempts', 'focus_sessions', 'assessments', 'quiz_questions'], () => api.garden.view(), [])
  const [run, setRun] = useState<RunSetup | null>(null)
  const [opened, setOpened] = useState<{ id: string; isNew: boolean } | null>(null)
  const [plant, setPlant] = useState<string | null>(null)
  const [info, setInfo] = useState(false)
  const [error, setError] = useState('')
  const [noise, setNoise] = useState(soundOn())
  const busy = useRef(false)
  useEffect(() => {
    void api.garden.visit().then((v) => {
      setAway(v.away)
      reload()
    })
  }, [reload])
  const act = async (f: () => Promise<unknown>): Promise<void> => {
    if (busy.current) return
    busy.current = true
    setError('')
    try {
      await f()
      reload()
    } catch (e) {
      setError(clean(e))
    } finally {
      busy.current = false
    }
  }
  if (!live) return <div />
  const g = live.state
  const z = zoneOf(g.stage)
  const leftToday = RUNS_A_DAY - live.runsToday
  const can = live.runs > 0 && leftToday > 0
  const fly = (kind: 'stage' | 'exam'): void => void act(async () => setRun(await api.garden.start(kind)))
  const seed = (): void => void act(async () => setOpened(await api.garden.plant()))
  const team = (ids: string[]): void => void act(() => api.garden.team(ids))
  const have = Object.keys(g.owned).length

  if (run)
    return (
      <GardenRun
        setup={run}
        onEnd={async (r) => {
          const out = await api.garden.finish(run.id, r.won)
          reload()
          return out.seeds ? `It left you ${s(out.seeds, 'seed')}.` : r.won ? 'The way ahead is open.' : ''
        }}
        onLeave={() => {
          setRun(null)
          reload()
        }}
      />
    )
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 px-6 py-7 max-md:px-4">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-semibold">Garden</h1>
          <p className="mt-1 text-sm text-muted">Guard your planet with plants you earn by studying.</p>
        </div>
        <dl className="flex gap-5 text-center text-[12px] text-muted">
          {([['Runs', live.runs], ['Seeds', live.seeds], ['Light', live.light]] as const).map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse">
              <dt>{k}</dt>
              <dd className="text-xl font-semibold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </header>
      {away && away.hours >= 1 && (
        <p className="text-sm text-muted">
          Your plants kept watch for {s(away.hours, 'hour')}
          {away.seeds ? ' and found a seed.' : '.'}
        </p>
      )}

      <section className="card flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold">{z.name}</h2>
          <p className="text-sm text-muted">{z.boss ? 'The Keeper is waiting. Beat it to move on.' : `Wave ${z.wave} of 3, then its Keeper. Hold out for two minutes.`}</p>
        </div>
        <button className="btn-primary px-6 py-2.5 text-base" disabled={!can} onClick={() => fly('stage')}>
          <Icon name="rocket" /> Fly
        </button>
        {!can && (
          <p className="w-full text-sm text-muted">
            {leftToday <= 0 ? 'That’s today’s five runs. More tomorrow.' : 'No runs left. Three quick questions earn one.'}
            {leftToday > 0 && (
              <button className="ml-2 underline" onClick={() => navigate({ name: 'recall' })}>
                Take a quiz
              </button>
            )}
          </p>
        )}
        {can && <p className="w-full text-[12.5px] text-muted">{s(leftToday, 'run')} left today</p>}
      </section>

      {live.exam && (
        <section className="card flex flex-wrap items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">
              Exam boss: {live.exam.title} ({live.exam.module})
            </h2>
            <p className="text-sm text-muted">
              {live.exam.days <= 1 ? 'The test is tomorrow or sooner.' : `The test is in ${live.exam.days} days.`} Every {live.exam.module} question you get right this week weakens it. Beat it for 3 seeds.
            </p>
            <div className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${Math.round(live.exam.hp * 100)}% strength`}>
              <div className="h-full rounded-full" style={{ width: `${live.exam.hp * 100}%`, background: '#eab0c0' }} />
            </div>
            <p className="mt-1 text-[12px] text-muted">
              {Math.round(live.exam.hp * 100)}% strength, {s(live.exam.right, 'question')} right
            </p>
          </div>
          <button className="btn" disabled={!can} onClick={() => fly('exam')}>
            Fight it
          </button>
        </section>
      )}

      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="flex-1 font-semibold">Your team</h2>
          <button className={live.seeds ? 'btn-primary' : 'btn'} disabled={!live.seeds} onClick={seed}>
            Plant a seed{live.seeds > 1 ? ` (${live.seeds})` : ''}
          </button>
        </div>
        <div className="grid grid-cols-4 gap-3 max-sm:grid-cols-2">
          {Array.from({ length: TEAM }, (_, i) => g.team[i]).map((id, i) =>
            id ? (
              <button key={id} className="garden-plant" onClick={() => setPlant(id)}>
                <PlantArt id={id} size={64} />
                <b>{PLANT[id].name}</b>
                <span>Level {g.owned[id].lv}</span>
              </button>
            ) : (
              <div key={i} className="garden-plant opacity-60">
                <span className="my-auto">Empty</span>
              </div>
            )
          )}
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </section>

      <section className="card p-5">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="flex-1 font-semibold">
            Plants <span className="font-normal text-muted">{have} of {PLANTS.length}</span>
          </h2>
          <button
            className="btn"
            aria-pressed={noise}
            onClick={() => {
              setSound(!noise)
              setNoise(!noise)
            }}
          >
            Sound {noise ? 'on' : 'off'}
          </button>
          <button className="btn" onClick={() => setInfo(true)}>
            How it works
          </button>
        </div>
        {RARITIES.map((r) => (
          <div key={r} className="mt-4 first-of-type:mt-0">
            <h3 className="mb-2 text-[13px] font-medium" style={{ color: RARITY[r].color }}>
              {RARITY[r].name}
            </h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-2.5">
              {PLANTS.filter((p) => p.rarity === r).map((p) => {
                const o = g.owned[p.id]
                return (
                  <button key={p.id} className={`garden-plant ${g.team.includes(p.id) ? 'on' : ''}`} onClick={() => setPlant(p.id)}>
                    <PlantArt id={p.id} size={50} dim={!o} />
                    <b className={o ? '' : 'text-muted'}>{p.name}</b>
                    <span>{o ? `Level ${o.lv}` : 'Not found'}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>

      {opened && (
        <Modal title={opened.isNew ? 'A new plant' : 'Another one'} onClose={() => setOpened(null)}>
          <div className="flex flex-col items-center gap-2 pb-2 text-center">
            <PlantArt id={opened.id} size={128} />
            <div className="text-2xl font-semibold">{PLANT[opened.id].name}</div>
            <div style={{ color: RARITY[PLANT[opened.id].rarity].color }}>{RARITY[PLANT[opened.id].rarity].name}</div>
            <p className="max-w-xs text-sm text-muted">
              {PLANT[opened.id].does}
              {!opened.isNew && ((live.state.owned[opened.id]?.n ?? 2) <= 6 ? ' The extra one makes yours 15% stronger.' : ' Yours is as strong as extras can make it.')}
            </p>
            <div className="mt-3 flex gap-2">
              {live.seeds > 0 && (
                <button className="btn-primary" onClick={seed}>
                  Plant another ({live.seeds})
                </button>
              )}
              <button className="btn" onClick={() => setOpened(null)}>
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
      {plant && <PlantCard id={plant} v={live} onTeam={team} onGrow={() => void act(() => api.garden.grow(plant))} error={error} onClose={() => (setPlant(null), setError(''))} />}
      {info && <HowItWorks onClose={() => setInfo(false)} />}
    </div>
  )
}

function PlantCard({ id, v, onTeam, onGrow, error, onClose }: { id: string; v: GardenView; onTeam: (ids: string[]) => void; onGrow: () => void; error: string; onClose: () => void }): React.JSX.Element {
  const p = PLANT[id]
  const o = v.state.owned[id]
  const team = v.state.team
  const on = team.includes(id)
  const cost = o ? growCost(o.lv) : 0
  return (
    <Modal title={p.name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <PlantArt id={id} size={96} dim={!o} />
          <div className="min-w-0 flex-1">
            <div style={{ color: RARITY[p.rarity].color }}>{RARITY[p.rarity].name}</div>
            <p className="text-sm">{p.does}</p>
            {o ? (
              <p className="mt-1 text-[12.5px] text-muted">
                Level {o.lv}, {Math.round(power(o.lv, o.n) * 100)}% strength{o.n > 1 ? `, ${o.n - 1} extra found` : ''}
              </p>
            ) : (
              <p className="mt-1 text-[12.5px] text-muted">Not found yet. Seeds can hold it.</p>
            )}
          </div>
        </div>
        {o && (
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={o.lv >= MAX_LEVEL || v.light < cost} onClick={onGrow}>
              {o.lv >= MAX_LEVEL ? 'Fully grown' : `Grow to level ${o.lv + 1} (${cost} light)`}
            </button>
            {on ? (
              <button className="btn" disabled={team.length < 2} onClick={() => onTeam(team.filter((x) => x !== id))}>
                Take off the team
              </button>
            ) : (
              team.length < TEAM && (
                <button className="btn" onClick={() => onTeam([...team, id])}>
                  Add to the team
                </button>
              )
            )}
          </div>
        )}
        {o && v.light < cost && o.lv < MAX_LEVEL && <p className="text-[12.5px] text-muted">You have {v.light} light. Each right answer in a quiz gives one.</p>}
        {o && !on && team.length >= TEAM && (
          <div>
            <p className="mb-2 text-sm">Swap it in for:</p>
            <div className="flex flex-wrap gap-2">
              {team.map((x) => (
                <button key={x} className="pick" onClick={() => onTeam(team.map((y) => (y === x ? id : y)))}>
                  {PLANT[x].name}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </Modal>
  )
}

function HowItWorks({ onClose }: { onClose: () => void }): React.JSX.Element {
  return (
    <Modal title="How it works" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <p>Drag anywhere and your ship follows your thumb (on the PC: the mouse, or WASD). Your plants attack by themselves. Dodge, pick up light, and don’t let anything reach the planet.</p>
        <div>
          <h3 className="mb-1 font-semibold">Studying earns everything</h3>
          <ul className="list-disc pl-5">
            <li>A quick quiz: 1 run and 1 seed</li>
            <li>A longer quiz: 2 runs and 2 seeds</li>
            <li>25 minutes of focus: 2 runs and 1 seed</li>
            <li>Every right answer: 1 light, to grow a plant</li>
          </ul>
          <p className="mt-1 text-muted">A quiz needs a third right to earn a run. Five runs a day at most.</p>
        </div>
        <div>
          <h3 className="mb-1 font-semibold">Combos</h3>
          <ul className="list-disc pl-5">
            {COMBOS.map((c) => (
              <li key={c.name}>
                <b>{c.name}.</b> {c.how}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 font-semibold">What a seed holds</h3>
          <p>{RARITIES.map((r) => `${RARITY[r].name} ${RARITY[r].odds}%`).join(', ')}.</p>
          <p className="mt-1 text-muted">
            An Epic or better comes at least every {PITY.epic} seeds, and a Legendary or better every {PITY.legendary}. Seeds are never sold.
          </p>
        </div>
      </div>
    </Modal>
  )
}

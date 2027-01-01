// The 3D explorer: body parts, cells, chemistry and machines that come apart. Slide to explode, peel layers, tap a part
// for what it does, and quiz yourself on the names.

import { useEffect, useMemo, useRef, useState } from 'react'
import { AskInClaude } from '@/components/PhoneBits'
import { Icon } from '@/components/ui'
import { useRows } from '@/lib/data'
import { ANATOMY_CREDIT, modelById, MODELS, PHET_CREDIT, SIMS, simUrl } from '@/lib/explore/catalog'
import { openOwn, OWN, ownModel } from '@/lib/explore/own'
import { label, nameQuiz, saveMissed, shown, type NameQ } from '@/lib/explore/quiz'
import type { ExploreScene } from '@/lib/explore/scene'
import type { Built, Model, Part } from '@/lib/explore/types'
import { navigate } from '@/lib/nav'
import { setChatPlace } from '@/lib/studyChat'

export function ExplorePage({ id }: { id?: string }): React.JSX.Element {
  if (!id) return <Shelf />
  if (id.startsWith('sim:')) return <SimView id={id.slice(4)} />
  const m = id === 'own' ? ownModel() : modelById(id)
  return m ? <Viewer key={m.id + m.title} m={m} /> : <Shelf />
}

// ---------- The shelf ----------

function Shelf(): React.JSX.Element {
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const hit = (s: string): boolean => s.toLowerCase().includes(q.trim().toLowerCase())
  const groups = ['Body', 'Cells and chemistry', 'How things work'] as const
  const open = async (f?: File): Promise<void> => {
    if (!f) return
    setError('')
    try {
      if (!OWN.test(f.name)) throw new Error('That isn’t a 3D file this can open. Use GLB, glTF, OBJ or STL.')
      if (f.size > 150e6) throw new Error('That file is over 150 MB. Try a smaller export.')
      await openOwn(f)
      navigate({ name: 'explore', id: 'own' })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That file couldn’t be opened.')
    }
  }
  const sims = SIMS.filter((s) => hit(`${s.title} ${s.about}`))
  return (
    <div
      className="mx-auto max-w-5xl px-8 py-7 max-md:px-4"
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void open(e.dataTransfer.files[0])
      }}
    >
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl">Explorer</h1>
        <div className="relative">
          <Icon name="search" size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input className="field-boxed w-52 py-1.5 pl-8 text-sm" placeholder="Find a model" aria-label="Find a model" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn" onClick={() => file.current?.click()}>
          <Icon name="upload" /> Open your own 3D file
        </button>
        <input ref={file} type="file" accept=".glb,.gltf,.obj,.stl" hidden onChange={(e) => void open(e.target.files?.[0])} />
      </header>
      {error && <p className="mb-4 text-sm text-danger">{error}</p>}
      {groups.map((g) => {
        const xs = MODELS.filter((m) => m.group === g && hit(`${m.title} ${m.about}`))
        if (!xs.length) return null
        return (
          <section key={g} className="mb-7">
            <h2 className="mb-2 text-lg">{g}</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
              {xs.map((m) => (
                <Tile key={m.id} title={m.title} about={m.about} onClick={() => navigate({ name: 'explore', id: m.id })} />
              ))}
            </div>
          </section>
        )
      })}
      {sims.length > 0 && (
        <section className="mb-7">
          <h2 className="mb-0.5 text-lg">Simulations</h2>
          <p className="mb-2 text-[13px] text-muted">From PhET, so they need the internet.</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
            {sims.map((s) => (
              <Tile key={s.id} title={s.title} about={s.about} onClick={() => navigate({ name: 'explore', id: `sim:${s.id}` })} />
            ))}
          </div>
        </section>
      )}
      <p className="text-[12px] leading-relaxed text-muted">
        Body models: {ANATOMY_CREDIT}. Thinned out and regrouped for this app.
        <br />
        {PHET_CREDIT}.
      </p>
    </div>
  )
}
function Tile({ title, about, onClick }: { title: string; about: string; onClick: () => void }): React.JSX.Element {
  return (
    <button className="card px-4 py-3 text-left transition-colors hover:border-accent/60" onClick={onClick}>
      <span className="block font-semibold">{title}</span>
      <span className="mt-0.5 block text-[13px] leading-snug text-muted">{about}</span>
    </button>
  )
}

function SimView({ id }: { id: string }): React.JSX.Element {
  const s = SIMS.find((x) => x.id === id)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const f = (): void => setOnline(navigator.onLine)
    window.addEventListener('online', f)
    window.addEventListener('offline', f)
    return () => {
      window.removeEventListener('online', f)
      window.removeEventListener('offline', f)
    }
  }, [])
  if (!s) return <Shelf />
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 px-3">
        <button className="btn-ghost" onClick={() => navigate({ name: 'explore' })}>
          <Icon name="back" /> Explorer
        </button>
        <span className="text-sm font-medium">{s.title}</span>
      </div>
      {online ? (
        <iframe title={s.title} src={simUrl(s)} sandbox="allow-scripts allow-same-origin" allow="fullscreen" className="min-h-0 w-full flex-1 bg-white" />
      ) : (
        <p className="flex-1 p-8 text-sm text-muted">You’re offline. Simulations need the internet; the 3D models don’t.</p>
      )}
      <p className="shrink-0 px-4 py-1.5 text-[12px] text-muted">{PHET_CREDIT}</p>
    </div>
  )
}

// ---------- One model ----------

function Viewer({ m }: { m: Model }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ExploreScene | null>(null)
  const [built, setBuilt] = useState<Built | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<Part | null>(null)
  const [apart, setApart] = useState(0)
  const [off, setOff] = useState<Set<string>>(() => new Set(m.layers.filter((l) => l.off).map((l) => l.id)))
  const [gone, setGone] = useState<Set<string>>(new Set())
  const [running, setRunning] = useState(false)
  const [choice, setChoice] = useState(m.choice ? (m.id === 'atom' ? 'C' : m.choice.values[0].id) : undefined)
  const [find, setFind] = useState('')
  const [panel, setPanel] = useState(false) // (narrow screens: the list slides up)
  const [quiz, setQuiz] = useState<{ qs: NameQ[]; at: number; given: string[]; saved?: number } | null>(null)
  const modules = useRows('modules', { archived: 0 }, 'sort') ?? []
  const quizRef = useRef(quiz)
  quizRef.current = quiz

  useEffect(() => {
    let alive = true
    void Promise.all([import('@/lib/explore/scene'), m.build(choice)])
      .then(([{ ExploreScene }, b]) => {
        if (!alive || !canvas.current) return
        const s = (scene.current ??= new ExploreScene(canvas.current))
        s.onPick = (p) => !quizRef.current && setPicked(p)
        label(b.parts)
        s.load(b, m.layers)
        s.setLayers(off)
        setBuilt(b)
        setPicked(null)
        setApart(0)
        setGone(new Set())
      })
      .catch((e) => alive && setError(e instanceof Error && /webgl/i.test(e.message) ? 'This device couldn’t start 3D graphics.' : 'This model didn’t load. Try again.'))
    return () => {
      alive = false
    }
  }, [m, choice]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      scene.current?.dispose()
      scene.current = null
    },
    []
  )
  useEffect(() => scene.current?.explode(apart), [apart, built])
  useEffect(() => scene.current?.setLayers(off), [off, built])
  useEffect(() => scene.current?.hide(gone), [gone, built])
  useEffect(() => scene.current?.run(running), [running, built])
  // The chat knows what you're looking at.
  useEffect(
    () =>
      setChatPlace({
        title: `3D model: ${m.title}`,
        moduleId: null,
        read: async () => ({ text: `The student is looking at a 3D model: ${m.title}. ${m.about}${picked ? ` They tapped "${picked.name}": ${picked.what}` : ''}`, section: picked?.name ?? '' })
      }),
    [m, picked]
  )

  const choose = (p: Part | null): void => {
    setPicked(p)
    setPanel(false)
    scene.current?.choose(p?.id ?? null, true)
  }
  const flip = (id: string): void => setOff((o) => (o.has(id) ? new Set([...o].filter((x) => x !== id)) : new Set([...o, id])))
  const parts = built?.parts ?? []
  const needle = find.trim().toLowerCase()
  const listed = useMemo(() => parts.filter((p) => p.name.toLowerCase().includes(needle)).sort((a, b) => a.name.localeCompare(b.name)), [parts, needle])
  const reset = (): void => {
    setApart(0)
    setGone(new Set())
    setOff(new Set(m.layers.filter((l) => l.off).map((l) => l.id)))
    setPicked(null)
    scene.current?.choose(null)
    scene.current?.home()
  }

  // ---------- name this part ----------
  const ask = (q: NonNullable<typeof quiz>): void => scene.current?.choose(q.qs[q.at]?.part.id ?? null, true)
  const begin = (): void => {
    const q = { qs: nameQuiz(parts), at: 0, given: [] }
    setRunning(false)
    setPicked(null)
    setPanel(false)
    setGone(new Set())
    setApart(m.group === 'Body' ? 0.12 : 0.45)
    setQuiz(q)
    setTimeout(() => ask(q), 350)
  }
  const answer = (o: string): void => setQuiz((q) => q && { ...q, given: [...q.given, o] })
  const next = (): void => {
    if (!quiz) return
    const q = { ...quiz, at: quiz.at + 1 }
    setQuiz(q)
    if (q.at < q.qs.length) return ask(q)
    scene.current?.choose(null)
    scene.current?.home()
    const missed = q.qs.filter((x, i) => q.given[i] !== shown(x.part))
    void saveMissed(m, missed, parts, modules)
      .then((saved) => setQuiz((x) => x && { ...x, saved }))
      .catch(() => {})
  }
  const stop = (): void => {
    setQuiz(null)
    reset()
  }
  const canQuiz = useMemo(() => new Set(parts.filter((p) => p.quiz !== false).map(shown)).size >= 4, [parts]) && m.id !== 'own'

  return (
    <div className="explore">
      <div className="explore-stage">
        <canvas ref={canvas} aria-label={`3D model: ${m.title}. Drag to turn, scroll to zoom, tap a part.`} />
      </div>
      <header className="explore-top">
        <button className="btn-ghost" onClick={() => navigate({ name: 'explore' })} aria-label="Back to all models">
          <Icon name="back" />
        </button>
        <div className={m.choice ? 'shrink-0' : 'min-w-0'}>
          <h1 className="truncate pb-1 text-2xl leading-tight">{m.title}</h1>
          {!built && !error && <p className="text-sm text-muted">Loading…</p>}
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
        {m.choice && !quiz && (
          <select className="field-boxed ml-2 py-1.5 text-sm" aria-label={m.choice.label} value={choice} onChange={(e) => setChoice(e.target.value)}>
            {m.choice.values.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
      </header>

      {!quiz && (
        <aside className={`explore-list ${panel ? 'open' : ''}`}>
          {m.layers.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {m.layers
                .filter((l) => parts.some((p) => p.layer === l.id))
                .map((l) => (
                  <button key={l.id} className={`explore-layer ${off.has(l.id) ? 'off' : ''}`} aria-pressed={!off.has(l.id)} onClick={() => flip(l.id)}>
                    <i style={{ background: `#${l.color.toString(16).padStart(6, '0')}` }} />
                    {l.name}
                  </button>
                ))}
            </div>
          )}
          <input className="field-boxed mb-2 w-full py-1.5 text-sm" placeholder={`Find one of ${parts.length} parts`} aria-label="Find a part" value={find} onChange={(e) => setFind(e.target.value)} />
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {listed.map((p) => (
              <li key={p.id}>
                <button className={`explore-part ${picked?.id === p.id ? 'on' : ''} ${gone.has(p.id) || off.has(p.layer) ? 'opacity-45' : ''}`} onClick={() => (setGone((g) => new Set([...g].filter((x) => x !== p.id))), choose(p))}>
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {picked && !quiz && (
        <section className="explore-card" aria-live="polite">
          <div className="flex items-start gap-2">
            <h2 className="flex-1 text-lg leading-snug">{picked.name}</h2>
            <button className="btn-ghost -mt-1 -mr-2 px-1.5" aria-label="Close" onClick={() => choose(null)}>
              <Icon name="x" />
            </button>
          </div>
          {picked.what && <p className="mt-1 text-[14.5px] leading-relaxed">{picked.what}</p>}
          <div className="mt-3 flex gap-2">
            <button
              className="btn"
              onClick={() => {
                setGone((g) => new Set([...g, picked.id]))
                choose(null)
              }}
            >
              Hide it
            </button>
            <button className="btn" onClick={() => setGone(new Set(parts.filter((p) => p.id !== picked.id).map((p) => p.id)))}>
              Only this
            </button>
            {gone.size > 0 && (
              <button className="btn" onClick={() => setGone(new Set())}>
                Show all
              </button>
            )}
          </div>
          <AskInClaude className="btn-ghost mt-2 -ml-2" text={`I’m looking at a 3D model of the ${m.title.toLowerCase()}. Tell me about this part: ${picked.name}. ${picked.what}\n\nWhat does it do, what is it next to, and what goes wrong when it’s damaged? Keep it short.`} />
        </section>
      )}

      {quiz && <QuizCard quiz={quiz} onAnswer={answer} onNext={next} onStop={stop} onAgain={begin} />}

      {!quiz && (
        <footer className="explore-bar">
          <label className="flex flex-1 items-center gap-3 text-sm">
            Pull apart
            <input type="range" min={0} max={1} step={0.01} value={apart} onChange={(e) => setApart(Number(e.target.value))} className="min-w-0 flex-1" />
          </label>
          {m.runs && (
            <button className="btn" aria-pressed={running} onClick={() => setRunning((r) => !r)}>
              <Icon name={running ? 'pause' : 'play'} /> {running ? 'Stop' : m.runs}
            </button>
          )}
          <button className="btn" onClick={reset}>
            Reset
          </button>
          <button className="btn md:hidden" aria-expanded={panel} onClick={() => setPanel((p) => !p)}>
            Parts
          </button>
          {canQuiz && (
            <button className="btn-primary" onClick={begin}>
              Quiz me
            </button>
          )}
        </footer>
      )}
      {!quiz && (
        <p className="explore-credit">
          {m.note ? `${m.note} ` : ''}
          {m.group === 'Body' ? ANATOMY_CREDIT : ''}
        </p>
      )}
    </div>
  )
}

function QuizCard({ quiz, onAnswer, onNext, onStop, onAgain }: { quiz: { qs: NameQ[]; at: number; given: string[]; saved?: number }; onAnswer: (o: string) => void; onNext: () => void; onStop: () => void; onAgain: () => void }): React.JSX.Element {
  const q = quiz.qs[quiz.at]
  const given = quiz.given[quiz.at]
  if (!q) {
    const right = quiz.qs.filter((x, i) => quiz.given[i] === shown(x.part)).length
    const missed = quiz.qs.filter((x, i) => quiz.given[i] !== shown(x.part))
    return (
      <section className="explore-card quiz">
        <h2 className="text-2xl">
          {right} of {quiz.qs.length}
        </h2>
        {missed.length > 0 && (
          <ul className="mt-2 flex max-h-52 flex-col gap-1.5 overflow-y-auto text-[14px]">
            {missed.map((x) => (
              <li key={x.part.id}>
                <b>{shown(x.part)}</b>
                {x.part.what ? `: ${x.part.what}` : ''}
              </li>
            ))}
          </ul>
        )}
        {!!quiz.saved && <p className="mt-2 text-[13px] text-muted">{quiz.saved === 1 ? 'The one you missed comes' : `${quiz.saved} you missed come`} back in Active recall.</p>}
        <div className="mt-4 flex gap-2">
          <button className="btn-primary" onClick={onAgain}>
            Again
          </button>
          <button className="btn" onClick={onStop}>
            Done
          </button>
        </div>
      </section>
    )
  }
  const right = shown(q.part)
  return (
    <section className="explore-card quiz" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg">What is the lit-up part?</h2>
        <span className="text-sm text-muted tabular-nums">
          {quiz.at + 1}/{quiz.qs.length}
        </span>
      </div>
      <div className="mt-3 grid gap-2">
        {q.options.map((o) => (
          <button key={o} disabled={!!given} className={`explore-option ${given && o === right ? 'right' : ''} ${given === o && o !== right ? 'wrong' : ''}`} onClick={() => onAnswer(o)}>
            {o}
          </button>
        ))}
      </div>
      {given && q.part.what && <p className="mt-3 text-[14px] leading-relaxed">{q.part.what}</p>}
      <div className="mt-3 flex gap-2">
        {given && (
          <button className="btn-primary" autoFocus onClick={onNext}>
            {quiz.at + 1 < quiz.qs.length ? 'Next' : 'Finish'}
          </button>
        )}
        <button className="btn-ghost" onClick={onStop}>
          Stop
        </button>
      </div>
    </section>
  )
}

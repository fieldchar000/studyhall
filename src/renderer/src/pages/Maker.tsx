// The Maker: say what you want to see and it becomes an interactive page, filed in its module and week. Made pages open
// here as tabs; on the phone they open and work the same, with no Claude or laptop.

import { useEffect, useRef, useState } from 'react'
import type { Material } from '@shared/types'
import { AskInClaude } from '@/components/PhoneBits'
import { Icon } from '@/components/ui'
import { currentWeek } from '@/lib/courses'
import { api, db, notifyChanged, track, useLive, useRows } from '@/lib/data'
import { forWeek } from '@/lib/explore/catalog'
import { change, clearError, closeTab, isMade, make, openTab, useMaker } from '@/lib/maker'
import { navigate, replaceRoute } from '@/lib/nav'
import { fileSrc, isPhoneApp } from '@/lib/platform'
import { saveRecall } from '@/lib/recallSave'
import { setChatPlace } from '@/lib/studyChat'

const FORMS = [
  ['', 'Best fit'],
  ['3d', '3D'],
  ['simulation', 'Simulation'],
  ['diagram', 'Diagram'],
  ['steps', 'Step by step']
] as const

export function MakerPage({ id, module, week, ask }: { id?: string; module?: string; week?: string; ask?: string }): React.JSX.Element {
  const files = useRows('materials', { kind: 'html' }, 'title')
  const made = (files ?? []).filter(isMade)
  const m = made.find((x) => x.id === id)
  if (id && files && m) return <MadePage key={m.id} m={m} made={made} />
  return <Home made={made} module={module} week={week} ask={ask} />
}

// ---------- Asking ----------

function Home({ made, module, week, ask }: { made: Material[]; module?: string; week?: string; ask?: string }): React.JSX.Element {
  const phone = isPhoneApp()
  const st = useMaker()
  const modules = useRows('modules', { archived: 0 }, 'sort') ?? []
  const weeks = useRows('weeks', {}, 'number') ?? []
  const [q, setQ] = useState(ask ?? st.input?.ask ?? '')
  const [mod, setMod] = useState(module ?? st.input?.moduleId ?? '')
  const [wk, setWk] = useState(week ?? st.input?.weekId ?? '')
  const [form, setForm] = useState(st.input?.form ?? '')
  const [model, setModel] = useState('sonnet')
  const mine = weeks.filter((w) => w.module_id === mod)
  const busy = st.stage != null
  const ready = forWeek(q, 3)
  const words = (q.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter((w) => !/^(visuali|simulat|diagram|interact|about|which|their|between)/.test(w))
  const same = words.length ? made.filter((m) => words.filter((w) => m.title.toLowerCase().includes(w.slice(0, 7))).length >= Math.min(2, words.length)).slice(0, 2) : []
  const go = (): void => void (q.trim() && !busy && make({ ask: q.trim(), moduleId: mod || null, weekId: wk || null, form: form || undefined, model }))
  const groups = [...modules.map((m) => ({ id: m.id, name: m.name, items: made.filter((x) => x.module_id === m.id) })), { id: '', name: 'No module', items: made.filter((x) => !modules.some((m) => m.id === x.module_id)) }].filter((g) => g.items.length)
  return (
    <div className="mx-auto max-w-4xl px-8 py-7 max-md:px-4">
      <h1 className="mb-1 text-3xl">Maker</h1>
      <p className="mb-5 text-sm text-muted">{phone ? 'Pages made on your laptop. They work here without it.' : 'Say what you want to see. You get a page you can move, change and step through.'}</p>
      {!phone && (
        <section className="card mb-7 p-5">
          <textarea
            className="field-boxed w-full resize-none text-[15px]"
            rows={3}
            placeholder="How blood pressure changes when the heart beats faster or the arteries narrow"
            aria-label="What do you want to see?"
            value={q}
            disabled={busy}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                go()
              }
            }}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Kind of page">
            {FORMS.map(([v, label]) => (
              <button key={v} className={form === v ? 'btn-primary' : 'btn'} aria-pressed={form === v} disabled={busy} onClick={() => setForm(v)}>
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className="field-boxed w-auto py-1.5 text-sm" aria-label="Module" value={mod} disabled={busy} onChange={(e) => (setMod(e.target.value), setWk(currentWeek(weeks.filter((w) => w.module_id === e.target.value), new Set())?.id ?? ''))}>
              <option value="">General knowledge only</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  From {m.name}
                </option>
              ))}
            </select>
            {mine.length > 0 && (
              <select className="field-boxed w-auto max-w-60 py-1.5 text-sm" aria-label="Week" value={wk} disabled={busy} onChange={(e) => setWk(e.target.value)}>
                <option value="">Any week</option>
                {mine.map((w) => (
                  <option key={w.id} value={w.id}>
                    Week {w.number}
                    {w.title ? `: ${w.title}` : ''}
                  </option>
                ))}
              </select>
            )}
            <select className="field-boxed w-auto py-1.5 text-sm" aria-label="Claude model" value={model} disabled={busy} onChange={(e) => setModel(e.target.value)}>
              <option value="haiku">Haiku, lightest</option>
              <option value="sonnet">Sonnet</option>
              <option value="opus">Opus, uses the most</option>
            </select>
            <button className="btn-primary ml-auto" disabled={!q.trim() || busy} onClick={go}>
              <Icon name="spark" /> Make it
            </button>
          </div>
          {busy && (
            <p className="mt-3 flex items-center gap-2 text-sm" role="status">
              <span className="maker-dot" /> {st.stage}… You can carry on with something else.
            </p>
          )}
          {st.error && (
            <p className="mt-3 text-sm text-danger" role="alert">
              {st.error}
            </p>
          )}
          {!busy && (ready.length > 0 || same.length > 0) && (
            <div className="mt-4 border-t border-line pt-3 text-sm">
              <span className="text-muted">You already have:</span>{' '}
              {same.map((m) => (
                <button key={m.id} className="btn-ghost" onClick={() => navigate({ name: 'make', id: m.id })}>
                  <Icon name="spark" /> {m.title}
                </button>
              ))}
              {ready.map((r) => (
                <button key={r.id} className="btn-ghost" onClick={() => navigate({ name: 'explore', id: r.id })}>
                  <Icon name={r.sim ? 'flask' : 'cube'} /> {r.title}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {groups.map((g) => (
        <section key={g.id} className="mb-6">
          <h2 className="mb-1 text-lg">{g.name}</h2>
          <ul>
            {g.items.map((m) => {
              const w = weeks.find((x) => x.id === m.week_id)
              return (
                <li key={m.id} className="border-t border-line first:border-t-0">
                  <button className="flex w-full items-center gap-3 py-2.5 text-left hover:text-accent" onClick={() => navigate({ name: 'make', id: m.id })}>
                    <Icon name="spark" size={17} className="shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{m.title}</span>
                    {w && <span className="shrink-0 text-[13px] text-muted">Week {w.number}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {!made.length && phone && <p className="text-sm text-muted">None yet. Make one on your laptop and it turns up here.</p>}
    </div>
  )
}

// ---------- A made page ----------

function MadePage({ m, made }: { m: Material; made: Material[] }): React.JSX.Element {
  const phone = isPhoneApp()
  const st = useMaker()
  const frame = useRef<HTMLIFrameElement>(null)
  const modules = useRows('modules', { archived: 0 }, 'sort') ?? []
  const weeks = useRows('weeks', {}, 'number') ?? []
  const spec = useLive(['materials'], () => (phone ? Promise.resolve(null) : api.maker.spec(m.id).catch(() => null)), [m.id]).data
  const [q, setQ] = useState('')
  const [note, setNote] = useState('')
  const [broke, setBroke] = useState('')
  const [more, setMore] = useState(false)
  const week = weeks.find((w) => w.id === m.week_id)
  const mine = st.changing === m.id

  useEffect(() => openTab(m.id), [m.id])
  useEffect(() => {
    setBroke('')
    const on = (e: MessageEvent): void => {
      if (!frame.current || e.source !== frame.current.contentWindow || e.data?.sh !== 'made') return
      const d = e.data as { kind: string; id?: string; ask?: string; options?: string[]; answer?: string; given?: string; message?: string }
      if (d.kind === 'explore' && d.id) navigate({ name: 'explore', id: String(d.id) })
      if (d.kind === 'error') setBroke(String(d.message ?? 'unknown').slice(0, 300))
      if (d.kind === 'miss' && m.module_id && d.ask && Array.isArray(d.options) && d.options.length >= 2)
        void saveRecall(m.module_id, week?.number ?? 1, `Maker: ${m.title}`, m.title, [{ prompt: String(d.ask).slice(0, 600), options: d.options.slice(0, 6).map((o) => String(o).slice(0, 300)), answer: String(d.answer).slice(0, 300) }])
          .then((n) => n && setNote('That one comes back in Active recall.'))
          .catch(() => {})
      if (d.kind === 'explain')
        void (phone ? Promise.resolve(null) : api.maker.explain(m.id, String(d.given ?? '').slice(0, 2000)))
          .then((r) => r?.feedback ?? 'Marking needs Claude on your laptop. Check your answer against the facts below.')
          .catch((e) => (e instanceof Error ? e.message.replace(/^Error invoking[^:]+: (Error: )?/, '') : 'Couldn’t mark it.'))
          .then((feedback) => frame.current?.contentWindow?.postMessage({ sh: 'studyhall', kind: 'marked', feedback }, '*'))
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [m.id, m.local_path, m.module_id, m.title, week?.number, phone])
  // The chat knows what page this is.
  useEffect(
    () =>
      setChatPlace({
        title: m.title,
        moduleId: m.module_id,
        read: async () => ({ text: spec ? `An interactive page: ${spec.title}. ${spec.facts.map((f) => f.text).join(' ')}` : m.title, section: '' })
      }),
    [m.title, m.module_id, spec]
  )
  const shut = (id: string): void => {
    closeTab(id)
    if (id !== m.id) return
    const left = st.tabs.filter((t) => t !== id && made.some((x) => x.id === t))
    replaceRoute(left.length ? { name: 'make', id: left[left.length - 1] } : { name: 'make' })
  }
  const send = async (ask: string): Promise<void> => {
    if (ask.trim() && (await change(m.id, ask.trim()))) setQ('')
  }
  const tabs = st.tabs.map((t) => made.find((x) => x.id === t)).filter((x): x is Material => !!x)
  return (
    <div className="flex h-full flex-col">
      <div className="maker-tabs">
        <button className="btn-ghost shrink-0" onClick={() => navigate({ name: 'make' })} aria-label="New page">
          <Icon name="plus" /> New
        </button>
        {tabs.map((t) => (
          <div key={t.id} className={`maker-tab ${t.id === m.id ? 'on' : ''}`}>
            <button aria-current={t.id === m.id || undefined} onClick={() => replaceRoute({ name: 'make', id: t.id })}>
              {t.title}
            </button>
            <button aria-label={`Close ${t.title}`} onClick={() => shut(t.id)}>
              <Icon name="x" size={12} />
            </button>
          </div>
        ))}
        <button className="btn-ghost ml-auto shrink-0" aria-expanded={more} onClick={() => setMore((x) => !x)}>
          {week ? `Week ${week.number}` : (modules.find((x) => x.id === m.module_id)?.name ?? 'File it')} <Icon name="chevron" size={13} />
        </button>
      </div>
      {more && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <select className="field-boxed w-auto py-1.5 text-sm" aria-label="Module" value={m.module_id ?? ''} onChange={(e) => void db.update('materials', m.id, { module_id: e.target.value || null, week_id: null } as Partial<Material>)}>
            <option value="">No module</option>
            {modules.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          {m.module_id && (
            <select className="field-boxed w-auto py-1.5 text-sm" aria-label="Week" value={m.week_id ?? ''} onChange={(e) => void db.update('materials', m.id, { week_id: e.target.value || null } as Partial<Material>)}>
              <option value="">No week</option>
              {weeks
                .filter((w) => w.module_id === m.module_id)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    Week {w.number}
                  </option>
                ))}
            </select>
          )}
          {phone && <AskInClaude text={`I’m studying an interactive page called “${m.title}”. Explain the idea behind it in plain words, then ask me one question to check I’ve got it.`} />}
          {!phone && (
            <button className="btn" onClick={() => void track(api.maker.share(m.id)).then((p) => p && setNote('Saved. Anyone can open that file, without the app.'))}>
              <Icon name="upload" /> Save a copy to share
            </button>
          )}
          <button
            className="btn ml-auto"
            onClick={() => {
              shut(m.id)
              void db.remove('materials', m.id)
            }}
          >
            <Icon name="trash" /> Delete
          </button>
        </div>
      )}
      <iframe key={m.local_path} ref={frame} title={m.title} src={fileSrc(m.id, m.file_name)} sandbox="allow-scripts" className="min-h-0 w-full flex-1 bg-[#070b1a]" />
      {!phone && (
        <form
          className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-4 py-2.5"
          onSubmit={(e) => {
            e.preventDefault()
            void send(q)
          }}
        >
          <input className="field-boxed min-w-0 flex-1 py-2 text-sm" placeholder="Change something: “add a slider for vessel width”" aria-label="Change something on this page" value={q} disabled={st.stage != null} onChange={(e) => (setQ(e.target.value), clearError())} />
          {broke && !mine && (
            <button type="button" className="btn" disabled={st.stage != null} onClick={() => void send(`Part of the page doesn't work. The error is: ${broke}. Fix it and keep everything else.`)}>
              Fix it
            </button>
          )}
          {spec?.canUndo && !mine && (
            <button type="button" className="btn" onClick={() => void track(api.maker.undo(m.id)).then(() => notifyChanged('materials'))}>
              Undo last change
            </button>
          )}
          <button className="btn-primary" disabled={!q.trim() || st.stage != null}>
            Change it
          </button>
          {(mine || st.error || note) && (
            <p className={`basis-full text-[13px] ${st.error ? 'text-danger' : 'text-muted'}`} role="status">
              {mine ? `${st.stage}…` : st.error || note}
            </p>
          )}
        </form>
      )}
    </div>
  )
}

// GK's space → Workshop: open source for making games, hand-picked and sorted, in plain words. Built around Unreal
// Engine 5.9 and Talos. Each one opens to how to use it, whether you may sell a game made with it, and if it's looked after.

import { useEffect, useMemo, useState } from 'react'
import type { WorkshopExplained, WorkshopRepo } from '@shared/types'
import picks from '@shared/workshop.json'
import { Icon } from '@/components/ui'
import { api, track } from '@/lib/data'
import { isPhoneApp } from '@/lib/platform'

const phone = isPhoneApp()
const KINDS: [string, string][] = [
  ['terrain', 'Worlds'],
  ['vfx', 'Effects'],
  ['shaders', 'Shaders'],
  ['gameplay', 'Gameplay'],
  ['assets', 'Models'],
  ['sound', 'Sound'],
  ['tools', 'Tools'],
  ['ai', 'AI helpers'],
  ['learn', 'Learning']
]
const ENGINES = [
  ['', 'Everything'],
  ['U', 'Unreal'],
  ['T', 'Talos'],
  ['B', 'Blender']
] as const
const MADE_FOR: Record<string, string> = { U: 'Unreal', A: 'Any engine', B: 'Blender', L: 'Unity, to learn from', O: 'Houdini', W: 'Web' }
const TALOS: Record<string, string> = {
  model: 'Talos loads GLB models, so save or export as GLB.',
  sound: 'Talos plays ordinary sound files, so these go straight in.',
  shader: 'Talos shaders are written in WGSL, which this includes.',
  texture: 'Its textures go into a Talos material file.'
}
const TALOS_DOCS: [string, string][] = [
  ['Materials', 'guides/materials'],
  ['Effects', 'guides/vfx'],
  ['Shaders', 'guides/shaders'],
  ['Animation', 'guides/animation'],
  ['Sound', 'guides/audio'],
  ['Asset library', 'guides/asset-library']
]

/** The licence as an answer to "can I sell a game made with this?" */
function licence(l: string, cat = ''): { short: string; long: string; tone: 'ok' | 'care' | 'no' } {
  if (/^(MIT|Apache-2|BSD|BSL-1|Zlib|ISC|Unlicense|CC0|0BSD)/i.test(l)) return { short: 'Free to use', long: `${l}: you can sell a game made with it. Keep its licence text with your game.`, tone: 'ok' }
  if (/^(MPL|LGPL)/i.test(l)) return { short: 'Free to use, share changes', long: `${l}: fine in a game you sell. If you change its own files, those changes must be shared.`, tone: 'ok' }
  if (/^A?GPL/i.test(l)) return { short: 'Fine as a tool', long: `${l}: what you make with it is yours. Building its code into your game would mean opening your game’s code too.`, tone: 'care' }
  if (/^CC-BY/i.test(l)) return { short: 'Free with credit', long: `${l}: use it and name the author.`, tone: 'ok' }
  if (!l && cat === 'learn') return { short: 'To read', long: 'Something to read and follow links from, so there’s nothing to put in your game.', tone: 'ok' }
  if (!l) return { short: 'No licence given', long: 'Nothing says you may use it. Look and learn, and ask the author before putting it in a game.', tone: 'no' }
  return { short: 'Own terms', long: 'It has its own licence. Read it on GitHub before putting it in a game.', tone: 'care' }
}
const TONE = { ok: '#93c2a4', care: '#d9c08a', no: '#d69a9f' }
function upkeep(r: WorkshopRepo): string {
  if (r.archived) return 'Finished, no more updates'
  const months = (Date.now() - Date.parse(r.pushed)) / (30.4 * 864e5)
  return months < 8 ? 'Looked after' : months < 24 ? 'Quiet lately' : `Last changed ${r.pushed.slice(0, 4)}`
}
const stars = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n))
const nameOf = (repo: string): string =>
  repo
    .split('/')[1]
    .replace(/[-_]/g, ' ')
    .replace(/^[a-z]/, (c) => c.toUpperCase())

type State = Awaited<ReturnType<typeof api.workshop.state>>

export function WorkshopPage(): React.JSX.Element {
  const [st, setSt] = useState<State>({ mine: [], saved: [], finds: [], foundAt: null, claude: false })
  const [engine, setEngine] = useState<(typeof ENGINES)[number][0]>('')
  const [kind, setKind] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [link, setLink] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const reload = (): void => void api.workshop.state().then(setSt)
  useEffect(() => {
    if (phone) return
    reload()
    void api.workshop.finds().then(reload, () => {})
  }, [])

  const all = useMemo(() => [...st.mine, ...(picks as WorkshopRepo[])], [st.mine])
  const fits = (r: WorkshopRepo): boolean => {
    if (engine === 'T' ? !r.talos : engine && r.for !== engine) return false
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    const hay = `${r.repo} ${nameOf(r.repo)} ${r.text} ${KINDS.find((k) => k[0] === r.cat)?.[1] ?? ''}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  }
  const isSaved = (r: WorkshopRepo): boolean => st.saved.some((s) => s.toLowerCase() === r.repo.toLowerCase())
  const everything = [...all, ...st.finds.filter((f) => !all.some((a) => a.repo === f.repo))]
  const fitting = all.filter(fits)
  const saved = everything.filter((r) => isSaved(r) && fits(r))
  const sections: { id: string; title: string; note?: string; rows: WorkshopRepo[] }[] = (
    [
      { id: 'saved', title: 'Saved', rows: saved },
      { id: 'mine', title: 'Added by you', rows: fitting.filter((r) => r.cat === 'mine') },
      { id: 'new', title: 'New this week', note: 'Found on GitHub automatically. Nobody has checked these.', rows: st.finds.filter(fits) },
      ...KINDS.map(([id, title]) => ({ id, title, rows: fitting.filter((r) => r.cat === id) }))
    ] as { id: string; title: string; note?: string; rows: WorkshopRepo[] }[]
  ).filter((s) => s.rows.length && (!kind || s.id === kind))

  const add = async (): Promise<void> => {
    if (!link.trim() || busy) return
    setBusy(true)
    setSaid('')
    try {
      const r = await track(api.workshop.add(link))
      setLink('')
      setQ('')
      setKind('')
      setEngine('')
      setOpen(r.repo)
      setSaid(r.cat === 'mine' ? '' : 'That one is already here.')
      reload()
    } catch (e) {
      setSaid(e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'That didn’t work.')
    }
    setBusy(false)
  }

  return (
    <div className="mx-auto max-w-5xl p-5 md:p-8">
      <h1 className="text-3xl">Workshop</h1>
      <p className="mb-5 mt-1 text-muted">{picks.length} open-source projects for making games in Unreal Engine 5.9 and Talos, picked by hand.</p>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input className="field-boxed min-w-52 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: water, dialogue, toon…" aria-label="Search the Workshop" />
        <div className="flex gap-0.5 rounded-lg bg-line/50 p-0.5 text-sm">
          {ENGINES.map(([id, label]) => (
            <button key={id} onClick={() => setEngine(id)} aria-pressed={engine === id} className={`rounded-md px-3 py-1 ${engine === id ? 'bg-panel font-medium shadow-sm' : 'text-muted'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="course-tabs">
        <button className={kind ? '' : 'on'} onClick={() => setKind('')}>
          All
        </button>
        {KINDS.map(([id, label]) => (
          <button key={id} className={kind === id ? 'on' : ''} onClick={() => setKind(kind === id ? '' : id)}>
            {label}
          </button>
        ))}
      </div>

      {engine === 'T' && (
        <p className="mb-5 text-sm text-muted">
          Talos is new and by invitation, so little is made just for it yet. These all work with it. Its own guides:{' '}
          {TALOS_DOCS.map(([label, path], i) => (
            <span key={path}>
              {i > 0 && ', '}
              <a className="underline" href={`https://docs.talosengine.ai/0.9/${path}/`} target="_blank" rel="noreferrer">
                {label}
              </a>
            </span>
          ))}
          .
        </p>
      )}

      {sections.map((s) => (
        <section key={s.id} className="card mb-5 px-5 pb-2 pt-4">
          <h2 className="text-lg">{s.title}</h2>
          {s.note && <p className="text-sm text-muted">{s.note}</p>}
          <ul className="mt-1">
            {s.rows.map((r) => (
              <Row
                key={r.repo}
                r={r}
                open={open === r.repo}
                saved={isSaved(r)}
                claude={st.claude}
                toggle={() => setOpen(open === r.repo ? null : r.repo)}
                save={() => void api.workshop.save(r.repo, !isSaved(r)).then(reload)}
                remove={r.cat === 'mine' ? () => void api.workshop.remove(r.repo).then(reload) : undefined}
              />
            ))}
          </ul>
        </section>
      ))}
      {!sections.length && <p className="py-10 text-center text-muted">Nothing here matches. Try another word, or choose Everything.</p>}

      {!phone && (
        <section className="card p-5">
          <h2 className="text-lg">Add your own</h2>
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void add()
            }}
          >
            <input className="field-boxed min-w-52 flex-1" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://github.com/owner/name" aria-label="GitHub link" />
            <button className="btn-primary" disabled={busy || !link.trim()}>
              {busy ? 'Looking…' : 'Add'}
            </button>
          </form>
          {said && <p className="mt-2 text-sm text-muted">{said}</p>}
        </section>
      )}
    </div>
  )
}

function Row({ r, open, saved, claude, toggle, save, remove }: { r: WorkshopRepo; open: boolean; saved: boolean; claude: boolean; toggle: () => void; save: () => void; remove?: () => void }): React.JSX.Element {
  const l = licence(r.licence, r.cat)
  return (
    <li className="workshop-row">
      <div className="flex items-start gap-2">
        <button className="min-w-0 flex-1 text-left" onClick={toggle} aria-expanded={open}>
          <span className="font-medium">{nameOf(r.repo)}</span>
          <span className="block text-sm text-muted">{r.text || 'No description.'}</span>
          <span className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
            <span>{MADE_FOR[r.for] ?? 'Any engine'}</span>
            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full" style={{ background: TONE[l.tone] }} />
              {l.short}
            </span>
            <span>{upkeep(r)}</span>
          </span>
        </button>
        {!phone && (
          <button className="icon-btn" onClick={save} aria-pressed={saved} aria-label={saved ? `Remove ${nameOf(r.repo)} from saved` : `Save ${nameOf(r.repo)}`} title={saved ? 'Saved' : 'Save'}>
            <Icon name="bookmark" weight={saved ? 'fill' : 'light'} />
          </button>
        )}
      </div>
      {open && <Details r={r} long={l.long} claude={claude} remove={remove} />}
    </li>
  )
}

function Details({ r, long, claude, remove }: { r: WorkshopRepo; long: string; claude: boolean; remove?: () => void }): React.JSX.Element {
  const [how, setHow] = useState<WorkshopExplained | null>(null)
  const [state, setState] = useState<'' | 'busy' | string>('')
  const explain = async (): Promise<void> => {
    setState('busy')
    try {
      setHow(await track(api.workshop.explain(r.repo)))
      setState('')
    } catch (e) {
      setState(e instanceof Error ? e.message.replace(/^.*?Error: /, '') : 'That didn’t work.')
    }
  }
  return (
    <div className="mt-3 max-w-2xl text-sm">
      <p>{long}</p>
      {r.talos && <p className="mt-1">{TALOS[r.talos]}</p>}
      <p className="mt-1 text-muted">
        {r.repo}, {stars(r.stars)} stars, last changed {new Date(r.pushed).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
      </p>
      {how && (
        <div className="mt-3">
          <p>{how.what}</p>
          <ol className="my-2 list-decimal pl-5">
            {how.steps.map((s, i) => (
              <li key={i} className="py-0.5">
                {s}
              </li>
            ))}
          </ol>
          {how.watch && <p className="text-muted">Watch out: {how.watch}</p>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a className="btn" href={`https://github.com/${r.repo}`} target="_blank" rel="noreferrer">
          <Icon name="external" /> Open on GitHub
        </a>
        {!phone && !how && (
          <button className="btn" disabled={!claude || state === 'busy'} onClick={() => void explain()}>
            {state === 'busy' ? 'Reading it…' : 'How do I use it?'}
          </button>
        )}
        {remove && (
          <button className="btn-ghost" onClick={remove}>
            Remove
          </button>
        )}
        {!phone && !claude && !how && <span className="text-xs text-muted">Sign in to Claude on the Nova page for a step-by-step.</span>}
      </div>
      {state && state !== 'busy' && <p className="mt-2 text-muted">{state}</p>}
    </div>
  )
}

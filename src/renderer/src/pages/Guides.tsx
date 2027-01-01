// Your study guides (HTML pages you've made or been given), opened inside Armillary with the Claude chat beside them:
// highlight something to have it explained, or "My mind went blank" for a one-minute refresher. Refreshers are kept as
// notes, so on the phone this page lists them and works with the laptop off.

import { useEffect, useRef, useState } from 'react'
import type { Material, Module, Note } from '@shared/types'
import type { ChatContext } from '../../../main/studyChat'
import { AskButtons, Markdown, REFRESHER, saveMarkdown } from '@/components/StudyChat'
import { MaterialViewer } from '@/components/MaterialViewer'
import { Icon } from '@/components/ui'
import { api, db, notifyChanged, track, useRows } from '@/lib/data'
import { formatBytes } from '@/lib/dates'
import { isMade } from '@/lib/maker'
import { navigate, useRoute } from '@/lib/nav'
import { fileSrc, isPhoneApp } from '@/lib/platform'
import { toggleMenu } from '@/lib/menu'
import { openChat, setChatPlace, setSelection, toggleChat, useChatState, wentBlank } from '@/lib/studyChat'

export function GuidesPage(): React.JSX.Element {
  const phone = isPhoneApp()
  const modules = useRows('modules', { archived: 0 }, 'sort') ?? []
  // (pages from the Maker have their own place)
  const files = useRows('materials', { kind: 'html' }, 'title')?.filter((m) => !isMade(m))
  const notes = useRows('notes', { mode: 'study' }, 'title') ?? []
  const refreshers = notes.filter((n) => n.title.startsWith(REFRESHER))
  const [open, setOpen] = useState<Note | null>(null)
  const [viewing, setViewing] = useState<Material | null>(null)
  const [drop, setDrop] = useState(false)
  const add = async (work: Promise<Material[]>): Promise<void> => {
    await track(work)
    notifyChanged('materials')
  }
  return (
    <div
      className="mx-auto flex max-w-4xl flex-col gap-5 px-6 py-7"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDrop(true)
      }}
      onDragLeave={(e) => void (!e.currentTarget.contains(e.relatedTarget as Node) && setDrop(false))}
      onDrop={(e) => {
        e.preventDefault()
        setDrop(false)
        const paths = [...e.dataTransfer.files].map((f) => api.materials.pathForFile(f)).filter((p) => /\.html?$/i.test(p))
        if (paths.length) void add(api.materials.importTo(null, paths))
      }}
    >
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <div className="label-caps">Study</div>
          <h1 className="font-display text-3xl font-semibold">Guides</h1>
          <p className="mt-1 text-sm text-muted">{phone ? 'One-minute refreshers from your guides and weeks. They work with your laptop off.' : 'Your HTML guides, with Claude beside them.'}</p>
        </div>
        {!phone && (
          <button className="btn-primary" onClick={() => void add(api.materials.pickTo(null))}>
            <Icon name="upload" /> Add a guide
          </button>
        )}
      </header>

      {!phone && (
        <section className={`card p-5 ${drop ? 'ring-2 ring-accent' : ''}`}>
          {files && !files.length && <p className="text-sm text-muted">Drop an HTML guide here, or press “Add a guide”. Armillary keeps its own copy.</p>}
          <ul className="flex flex-col">
            {(files ?? []).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
                <Icon name="book" size={20} className="text-brass" />
                <button className="min-w-0 flex-1 text-left" onClick={() => navigate({ name: 'guide', id: m.id })}>
                  <span className="block truncate font-medium">{m.title.replace(/_+/g, ' ')}</span>
                  <span className="block text-[12px] text-muted">{formatBytes(m.size_bytes)}</span>
                </button>
                <ModulePick value={m.module_id} modules={modules} onChange={(module_id) => void db.update('materials', m.id, { module_id, week_id: null } as Partial<Material>)} />
                <button className="btn" onClick={() => navigate({ name: 'guide', id: m.id })}>
                  Open
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {phone && !!files?.length && (
        <section className="card p-5">
          <h2 className="mb-2 font-semibold">Guides on this phone</h2>
          {files.map((m) => (
            <button key={m.id} className="flex w-full items-center gap-3 py-2 text-left text-sm" onClick={() => setViewing(m)}>
              <Icon name="book" /> <span className="min-w-0 flex-1 truncate">{m.title}</span>
              <span className="text-[12px] text-muted">{formatBytes(m.size_bytes)}</span>
            </button>
          ))}
        </section>
      )}

      <section className="card p-5">
        <h2 className="mb-1 font-semibold">When your mind goes blank</h2>
        <p className="mb-3 text-[12.5px] text-muted">
          {phone ? 'Tap one: a minute each.' : 'Each refresher is a minute’s read, and they’re all on your phone too. Make one from any guide with “My mind went blank”, or a set for a whole module here.'}
        </p>
        {!phone && <WeekSets modules={modules} made={refreshers} />}
        {!refreshers.length && phone && <p className="text-sm text-muted">None yet. Make some on your laptop: open a guide and press “My mind went blank”.</p>}
        <Refreshers items={refreshers} modules={modules} open={open} onOpen={setOpen} />
      </section>
      {viewing && <MaterialViewer material={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}

function ModulePick({ value, modules, onChange }: { value: string | null; modules: Module[]; onChange: (id: string | null) => void }): React.JSX.Element {
  return (
    <select className="field-boxed w-auto py-1 text-sm" value={value ?? ''} aria-label="Module" onChange={(e) => onChange(e.target.value || null)}>
      <option value="">No module</option>
      {modules.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  )
}

function Refreshers({ items, modules, open, onOpen }: { items: Note[]; modules: Module[]; open: Note | null; onOpen: (n: Note | null) => void }): React.JSX.Element {
  const groups = [...modules.map((m) => ({ id: m.id as string | null, name: m.name })), { id: null, name: 'Other' }]
  return (
    <>
      {groups.map((g) => {
        const xs = items.filter((n) => (g.id ? n.module_id === g.id : !modules.some((m) => m.id === n.module_id)))
        if (!xs.length) return null
        return (
          <div key={g.id ?? 'other'} className="mt-3">
            <div className="label-caps mb-1">{g.name}</div>
            {xs.map((n) => (
              <div key={n.id} className="border-t border-line first:border-t-0">
                <button className="flex w-full items-center gap-2 py-2.5 text-left text-sm" aria-expanded={open?.id === n.id} onClick={() => onOpen(open?.id === n.id ? null : n)}>
                  <Icon name="chevron" size={13} className={`transition-transform ${open?.id === n.id ? 'rotate-90' : ''}`} />
                  <span className="min-w-0 flex-1">{n.title.slice(REFRESHER.length)}</span>
                </button>
                {open?.id === n.id && (
                  <div className="pb-3 pl-6 text-sm">
                    <Markdown text={n.plain_text} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      })}
    </>
  )
}

/** One refresher per week of a module, from its slides and notes, made one after another. */
function WeekSets({ modules, made }: { modules: Module[]; made: Note[] }): React.JSX.Element | null {
  const weeks = useRows('weeks', {}, 'number') ?? []
  const [busy, setBusy] = useState('')
  const [said, setSaid] = useState('')
  const stop = useRef(false)
  const has = (m: Module, n: number): boolean => made.some((x) => x.module_id === m.id && new RegExp(`^${REFRESHER}Week ${n}(:|$| )`).test(x.title))
  const todo = (m: Module): typeof weeks => weeks.filter((w) => w.module_id === m.id && !has(m, w.number))
  const run = async (m: Module): Promise<void> => {
    stop.current = false
    setSaid('')
    let n = 0
    try {
      for (const w of todo(m)) {
        if (stop.current) break
        setBusy(`${m.name}, week ${w.number}…`)
        const r = await api.chat.weekRefresher(w.id)
        if (!r?.text) continue
        await saveMarkdown(REFRESHER + r.title, r.text, m.id)
        n++
      }
      setSaid(n ? `Made ${n} for ${m.name}.` : `No readable files in ${m.name}’s weeks yet.`)
    } catch (e) {
      setSaid((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    } finally {
      setBusy('')
    }
  }
  const able = modules.filter((m) => todo(m).length)
  if (!able.length && !busy && !said) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {busy ? (
        <>
          <span className="text-muted">Making {busy}</span>
          <button className="btn" onClick={() => (stop.current = true)}>
            Stop after this one
          </button>
        </>
      ) : (
        <>
          {!!able.length && <span className="text-muted">Make one per week for</span>}
          {able.map((m) => (
            <button key={m.id} className="pick" onClick={() => void run(m)}>
              {m.name} · {todo(m).length}
            </button>
          ))}
        </>
      )}
      {said && <span className="text-[12.5px] text-muted">{said}</span>}
    </div>
  )
}

/** One guide, full size, with the chat beside it. */
export function GuidePage({ id }: { id: string }): React.JSX.Element {
  const route = useRoute()
  const m = useRows('materials', { kind: 'html' })?.find((x) => x.id === id)
  const frame = useRef<HTMLIFrameElement>(null)
  const [chip, setChip] = useState<{ x: number; y: number } | null>(null)
  const { open } = useChatState()
  const title = (m?.title ?? '').replace(/_+/g, ' ')
  const moduleId = m?.module_id ?? null

  useEffect(() => {
    if (!title) return
    const waiting = new Map<number, (c: Partial<ChatContext>) => void>()
    let n = 0
    const onMessage = (e: MessageEvent): void => {
      if (!frame.current || e.source !== frame.current.contentWindow || e.data?.sh !== 'guide') return
      const d = e.data as { kind: string; id?: number; text?: string; section?: string; selection?: string; key?: string; rect?: { x: number; y: number; w: number; h: number } | null }
      if (d.kind === 'sel') {
        setSelection(String(d.text ?? '').slice(0, 4000))
        const f = frame.current.getBoundingClientRect()
        setChip(d.rect && (d.text?.length ?? 0) > 3 ? { x: Math.min(f.right - 230, Math.max(f.left + 8, f.left + d.rect.x)), y: Math.min(f.bottom - 50, f.top + d.rect.y + d.rect.h + 8) } : null)
      } else if (d.kind === 'move') setChip(null)
      else if (d.kind === 'key') void (d.key === 'j' ? toggleChat() : toggleMenu())
      else if (d.kind === 'context' && d.id != null) {
        waiting.get(d.id)?.({ text: String(d.text ?? '').slice(0, 9000), section: String(d.section ?? '').slice(0, 120), selection: String(d.selection ?? '').slice(0, 4000) })
        waiting.delete(d.id)
      }
    }
    window.addEventListener('message', onMessage)
    // What part of the guide is on screen: asked when you send something (an answer within a second, or without it).
    const read = (): Promise<Partial<ChatContext>> =>
      new Promise((done) => {
        const k = ++n
        waiting.set(k, done)
        frame.current?.contentWindow?.postMessage({ sh: 'studyhall', ask: 'context', id: k }, '*')
        setTimeout(() => (waiting.delete(k), done({})), 1500)
      })
    const back = setChatPlace({ title, moduleId, read })
    return () => {
      window.removeEventListener('message', onMessage)
      back()
    }
  }, [title, moduleId])

  if (!m) return <div className="p-8 text-sm text-muted">This guide isn’t here any more.</div>
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 px-3">
        <button className="btn-ghost" onClick={() => navigate({ name: 'guides' })}>
          <Icon name="back" /> Guides
        </button>
        <div className="min-w-0 flex-1 truncate text-sm font-medium">{title}</div>
        <button className="btn" onClick={wentBlank}>
          My mind went blank
        </button>
        <button className="btn" aria-pressed={open} onClick={() => openChat(!open)} title="Ctrl+J">
          <Icon name="chat" /> {open ? 'Hide chat' : 'Ask Claude'}
        </button>
      </div>
      <iframe
        key={route.name + id}
        ref={frame}
        title={m.title}
        src={`${fileSrc(m.id, m.file_name)}?guide=1`}
        sandbox="allow-scripts allow-same-origin allow-popups allow-modals"
        allow="fullscreen"
        className="min-h-0 w-full flex-1 rounded-tl-xl bg-white"
      />
      {chip && <AskButtons x={chip.x} y={chip.y} done={() => setChip(null)} />}
    </div>
  )
}

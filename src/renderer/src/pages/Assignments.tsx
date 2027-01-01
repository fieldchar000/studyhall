// Assignments: what's due, and for each one the plan Armillary prepared (what it's asking, outline, slides that help),
// its small steps, and your draft with comments from Claude as you write. You write it; Claude only comments. The plan,
// steps and draft sync, so on the phone you can read, tick off and write; planning and comments need the PC.

import { useEffect, useMemo, useRef, useState } from 'react'
import { generateHTML } from '@tiptap/core'
import type { Material, Note, Task } from '@shared/types'
import { MaterialViewer } from '@/components/MaterialViewer'
import { NoteEditor } from '@/components/NoteEditor'
import { Markdown } from '@/components/StudyChat'
import { Icon } from '@/components/ui'
import { api, db, notifyChanged, useLive, useRows } from '@/lib/data'
import { formatDateTime, relativeDue } from '@/lib/dates'
import { navigate } from '@/lib/nav'
import { NOTE_EXTENSIONS } from '@/lib/noteSchema'
import { isPhoneApp } from '@/lib/platform'
import { openTask, parseLabels, setDone } from '@/lib/tasks'

const clean = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
export const isAssignment = (t: Task): boolean => !t.parent_task_id && parseLabels(t).includes('Assignment')
const planTitle = (t: Task): string => `Plan: ${t.title}`.slice(0, 120)
const draftTitle = (t: Task): string => `Draft: ${t.title}`.slice(0, 120)

export function AssignmentsPage({ id }: { id?: string }): React.JSX.Element {
  const tasks = useRows('tasks', {}, 'due_at')
  const all = (tasks ?? []).filter(isAssignment)
  const open = all.filter((t) => t.status !== 'done')
  const done = all.filter((t) => t.status === 'done').slice(-8).reverse()
  const current = all.find((t) => t.id === id)
  if (current) return <OneAssignment key={current.id} task={current} steps={(tasks ?? []).filter((t) => t.parent_task_id === current.id)} />
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-6 py-7">
      <header>
        <div className="label-caps">Study</div>
        <h1 className="font-display text-3xl font-semibold">Assignments</h1>
        <p className="mt-1 text-sm text-muted">About a week before one is due, Armillary gathers the brief and your slides and lays out an outline and small steps. You get a reminder four days before.</p>
      </header>
      <section className="card p-5">
        {tasks && !open.length && <p className="text-sm text-muted">Nothing due. Assignments from PoliteMall appear here by themselves. For anything else, open its task and press “Plan this assignment”.</p>}
        <ul className="flex flex-col">
          {open.map((t) => (
            <AssignRow key={t.id} t={t} steps={(tasks ?? []).filter((s) => s.parent_task_id === t.id)} />
          ))}
        </ul>
      </section>
      {!!done.length && (
        <section className="card p-5">
          <h2 className="mb-1 font-semibold">Done</h2>
          {done.map((t) => (
            <button key={t.id} className="block w-full truncate py-1.5 text-left text-sm text-muted hover:text-ink" onClick={() => navigate({ name: 'assignments', id: t.id })}>
              {t.title}
            </button>
          ))}
        </section>
      )}
    </div>
  )
}

function AssignRow({ t, steps }: { t: Task; steps: Task[] }): React.JSX.Element {
  const left = steps.filter((s) => s.status !== 'done')
  return (
    <li className="border-t border-line first:border-t-0">
      <button className="flex w-full items-center gap-3 py-3 text-left" onClick={() => navigate({ name: 'assignments', id: t.id })}>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{t.title}</span>
          <span className="block truncate text-[12.5px] text-muted">{steps.length ? (left.length ? `Next: ${left[0].title}` : 'All steps done. Submit it if you haven’t.') : 'No plan yet'}</span>
        </span>
        <span className="shrink-0 text-right text-[12.5px]">
          <span className="block">{t.due_at ? relativeDue(t.due_at) : 'no date'}</span>
          {!!steps.length && (
            <span className="block text-muted">
              {steps.length - left.length} of {steps.length} steps
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

/** For Home: the next assignment and the step to do now. */
export function AssignmentHomeCard(): React.JSX.Element | null {
  const tasks = useRows('tasks', {}, 'due_at') ?? []
  const next = tasks.filter((t) => isAssignment(t) && t.status !== 'done' && t.due_at && Date.parse(t.due_at) > Date.now() - 864e5 && Date.parse(t.due_at) < Date.now() + 14 * 864e5).slice(0, 3)
  if (!next.length) return null
  return (
    <section className="card px-5 py-4">
      <h2 className="mb-1 text-xl">Assignments</h2>
      <ul>
        {next.map((t) => (
          <AssignRow key={t.id} t={t} steps={tasks.filter((s) => s.parent_task_id === t.id)} />
        ))}
      </ul>
    </section>
  )
}

function OneAssignment({ task, steps }: { task: Task; steps: Task[] }): React.JSX.Element {
  const phone = isPhoneApp()
  const notes = useRows('notes', { mode: 'study' })
  const plan = notes?.find((n) => n.title === planTitle(task))
  const draft = notes?.find((n) => n.title === draftTitle(task))
  const [tab, setTab] = useState<'plan' | 'draft'>('plan')
  const [error, setError] = useState('')
  const extra = useLive(['notes', 'tasks'], () => (phone ? Promise.resolve(null) : api.assign.info(task.id)), [task.id])
  useEffect(() => (phone ? undefined : api.assign.onChanged(extra.reload)), [phone, extra.reload])
  const working = extra.data?.working === task.id
  const make = async (): Promise<void> => {
    setError('')
    try {
      await api.assign.plan(task.id)
      notifyChanged('*')
    } catch (e) {
      setError(clean(e))
    }
  }
  const startDraft = async (): Promise<void> => {
    setTab('draft')
    if (draft || !notes) return
    // Your draft opens with the outline's headings to write under.
    const heads = plan ? headingsOf(plan) : []
    const content = JSON.stringify({ type: 'doc', content: heads.length ? heads.flatMap((h) => [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: h }] }, { type: 'paragraph' }]) : [{ type: 'paragraph' }] })
    await db.create('notes', { mode: 'study', title: draftTitle(task), content, plain_text: heads.join('\n\n'), module_id: task.module_id })
  }
  const sorted = [...steps].sort((a, b) => a.sort - b.sort)
  const why = error || extra.data?.failed || ''
  return (
    <div className={`mx-auto flex flex-col gap-4 px-6 py-6 ${tab === 'draft' ? 'h-full max-w-6xl max-md:h-auto' : 'max-w-4xl'}`}>
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <button className="btn-ghost -ml-2" onClick={() => navigate({ name: 'assignments' })}>
            <Icon name="back" /> Assignments
          </button>
          <h1 className="font-display text-2xl font-semibold">{task.title}</h1>
          <p className="text-sm text-muted">{task.due_at ? `Due ${formatDateTime(task.due_at)}, ${relativeDue(task.due_at)}` : 'No due date'}</p>
        </div>
        <button className="btn" onClick={() => openTask(task.id)}>
          Details
        </button>
        <button className="btn" onClick={() => void setDone(task, task.status !== 'done')}>
          <Icon name="check" /> {task.status === 'done' ? 'Not done after all' : 'I’ve submitted it'}
        </button>
      </header>
      <div className="flex gap-1.5">
        <button aria-pressed={tab === 'plan'} className={`pick ${tab === 'plan' ? 'on' : ''}`} onClick={() => setTab('plan')}>
          Plan
        </button>
        <button aria-pressed={tab === 'draft'} className={`pick ${tab === 'draft' ? 'on' : ''}`} onClick={() => void startDraft()}>
          Your draft
        </button>
      </div>

      {tab === 'plan' ? (
        <>
          {!!sorted.length && (
            <section className="card p-5">
              <h2 className="mb-2 font-semibold">Steps</h2>
              {sorted.map((s) => (
                <label key={s.id} className="flex items-start gap-3 py-1.5 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={s.status === 'done'} onChange={(e) => void setDone(s, e.target.checked)} />
                  <span className={`min-w-0 flex-1 ${s.status === 'done' ? 'text-muted line-through' : ''}`}>{s.title}</span>
                  {s.due_at && s.status !== 'done' && <span className="shrink-0 text-[12px] text-muted">{relativeDue(s.due_at)}</span>}
                </label>
              ))}
            </section>
          )}
          {!phone && !!extra.data?.info?.useful.length && <Slides items={extra.data.info.useful} />}
          <section className="card p-5">
            {plan ? (
              <NoteBody note={plan} />
            ) : (
              <p className="text-sm text-muted">
                {working ? 'Reading the brief and your slides. This takes a minute or two.' : phone ? 'No plan yet. Your laptop makes it, about a week before it’s due, and it appears here.' : 'No plan yet. Armillary makes one about a week before it’s due, or now if you like.'}
              </p>
            )}
            {!phone && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button className={plan ? 'btn' : 'btn-primary'} disabled={working || !task.due_at} onClick={() => void make()}>
                  <Icon name="spark" /> {working ? 'Planning…' : plan ? 'Plan it again' : 'Plan it now'}
                </button>
                {plan && (
                  <button className="btn" onClick={() => navigate({ name: 'notes', id: plan.id })}>
                    Edit as a note
                  </button>
                )}
                {why && !working && <span className="text-[13px] text-danger">{why}</span>}
              </div>
            )}
          </section>
        </>
      ) : (
        <Draft key={draft?.id ?? 'none'} task={task} draft={draft} />
      )}
    </div>
  )
}

/** The plan's outline headings, without their "(about 200 words)". */
function headingsOf(n: Note): string[] {
  try {
    const doc = JSON.parse(n.content) as { content?: { type: string; attrs?: { level?: number }; content?: { text?: string }[] }[] }
    return (doc.content ?? []).filter((x) => x.type === 'heading' && x.attrs?.level === 3).map((x) => (x.content ?? []).map((t) => t.text ?? '').join('').replace(/\s*\([^)]*\)\s*$/, '')).filter(Boolean)
  } catch {
    return []
  }
}

function NoteBody({ note }: { note: Note }): React.JSX.Element {
  const html = useMemo(() => {
    try {
      return generateHTML(JSON.parse(note.content), NOTE_EXTENSIONS)
    } catch {
      return ''
    }
  }, [note.content])
  return html ? <div className="note-content text-sm" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="whitespace-pre-wrap text-sm">{note.plain_text}</p>
}

function Slides({ items }: { items: { id: string; title: string; where: string; why: string }[] }): React.JSX.Element {
  const [open, setOpen] = useState<Material | null>(null)
  return (
    <section className="card p-5">
      <h2 className="mb-1 font-semibold">Slides that help</h2>
      {items.map((u) => (
        <button key={u.id} className="flex w-full items-center gap-3 py-2 text-left text-sm" onClick={() => void api.get('materials', u.id).then((m) => m && setOpen(m))}>
          <Icon name="book" className="text-brass" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{u.title}</span>
            <span className="block text-[12.5px] text-muted">{[u.where, u.why].filter(Boolean).join(': ')}</span>
          </span>
        </button>
      ))}
      {open && <MaterialViewer material={open} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** Your draft, with Claude's comments beside it: when you ask, or by itself when you pause after writing a fair bit. */
function Draft({ task, draft }: { task: Task; draft?: Note }): React.JSX.Element {
  const phone = isPhoneApp()
  const [auto, setAuto] = useState(() => localStorage.getItem('sh-draft-auto') !== '0')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const busyRef = useRef(false)
  const words = (s: string): string[] => s.trim().split(/\s+/).filter(Boolean)
  const text = draft?.plain_text ?? ''
  const checked = useRef<string | null>(null)
  if (checked.current == null && draft) checked.current = text // (what was there when you opened it isn't new writing)

  useEffect(() => api.chat.onText((tag, t) => tag === `draft:${task.id}` && setSaid((s) => s + t)), [task.id])
  const check = async (what: string, from = ''): Promise<void> => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(from || 'Reading your draft…')
    setError('')
    const before = said
    setSaid('')
    try {
      setSaid(await api.assign.check(task.id, what))
      if (!from) checked.current = what
    } catch (e) {
      setSaid(before)
      setError(clean(e))
    } finally {
      busyRef.current = false
      setBusy('')
    }
  }
  // As you write: 20 seconds' pause after 80 words or so of new writing.
  const added = Math.abs(words(text).length - words(checked.current ?? '').length)
  useEffect(() => {
    if (phone || !auto || added < 80) return
    const t = setTimeout(() => void check(text), 20_000)
    return () => clearTimeout(t)
  }, [text, auto]) // eslint-disable-line react-hooks/exhaustive-deps
  const word = async (): Promise<void> => {
    setError('')
    try {
      const f = await api.assign.pickDraft()
      if (f) await check(f.text, `Reading ${f.name}…`)
    } catch (e) {
      setError(clean(e))
    }
  }
  if (!draft) return <p className="text-sm text-muted">Opening your draft…</p>
  return (
    <div className="flex min-h-0 flex-1 gap-4 max-md:flex-col">
      <section className="card flex min-h-[420px] min-w-0 flex-1 flex-col overflow-hidden">
        <NoteEditor note={draft} />
        <div className="border-t border-line px-4 py-2 text-[12px] text-muted">{words(text).length} words</div>
      </section>
      {!phone && (
        <section className="card flex w-[340px] shrink-0 flex-col gap-3 overflow-hidden p-4 max-md:w-auto">
          <h2 className="font-semibold">Comments</h2>
          <div className="min-h-0 flex-1 overflow-y-auto text-[13.5px] leading-relaxed">
            {said ? <Markdown text={said} /> : <p className="text-muted">{busy || 'Claude points out what’s working and what to fix next, against the brief. It won’t write it for you.'}</p>}
          </div>
          {error && <p className="text-[13px] text-danger">{error}</p>}
          <label className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                setAuto(e.target.checked)
                localStorage.setItem('sh-draft-auto', e.target.checked ? '1' : '0')
              }}
            />
            Comment as I write
          </label>
          <div className="flex gap-2">
            <button className="btn-primary flex-1 justify-center" disabled={!!busy} onClick={() => void check(text)}>
              {busy ? 'Reading…' : 'Check my draft'}
            </button>
            <button className="btn" disabled={!!busy} onClick={() => void word()} title="Comments on a draft you’re writing in Word">
              Word file…
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

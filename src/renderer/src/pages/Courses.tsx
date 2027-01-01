// Courses: one place for everything in your modules. It opens on this week; pick a module and a week, and what's there
// is laid out by what you do with it: learn it, practise it, hand it in. The bigger pages (every file, past papers,
// grades…) are behind "All pages", and any of them can be pinned to the menu.

import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { Assessment, FlashcardDeck, Material, Module, Note, Task, Week } from '@shared/types'
import { dragProps, useDrop, WeekSelect, type Filed } from '@/components/Filing'
import { fileType, MaterialViewer, openMaterial } from '@/components/MaterialViewer'
import { Popover } from '@/components/Popover'
import { REFRESHER } from '@/components/StudyChat'
import { Icon } from '@/components/ui'
import { currentWeek, INSIDE, togglePin, usePins } from '@/lib/courses'
import { api, notifyChanged, track, useLive, useRows } from '@/lib/data'
import { forWeek } from '@/lib/explore/catalog'
import { fmtPct, summarize } from '@/lib/grades'
import { isMade } from '@/lib/maker'
import { navigate, replaceRoute } from '@/lib/nav'
import { isPhoneApp } from '@/lib/platform'
import { openTask } from '@/lib/tasks'
import { openWeekNote } from './Notes'

type Data = { modules: Module[]; weeks: Week[]; files: Material[]; notes: Note[]; decks: FlashcardDeck[]; assessments: Assessment[]; tasks: Task[]; videos: { id: string; title: string; module_id: string | null }[]; papers: { id: string; title: string; module_id: string | null; notes: string; kind: string }[] }
const clean = (s: string): string => s.replace(/\.(pdf|pptx?|docx?|html?)$/i, '').replace(/_+/g, ' ').trim()
const n = (x: number, one: string, many = `${one}s`): string => `${x} ${x === 1 ? one : many}`
const dueIn = (iso: string): string => {
  const d = Math.ceil((Date.parse(iso) - Date.now()) / 864e5)
  return d < 0 ? 'past due' : d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`
}

export function CoursesPage({ module: modId, week: weekId }: { module?: string; week?: string }): React.JSX.Element {
  const modules = useRows('modules', { archived: 0 }, 'sort')
  const weeks = useRows('weeks', {}, 'number')
  const files = useRows('materials', {}, 'sort')
  const notes = useRows('notes', { mode: 'study' }, 'title')
  const rest = useLive(
    ['flashcard_decks', 'assessments', 'tasks', 'videos', 'exam_papers'],
    async () => {
      const [decks, assessments, tasks, videos, papers] = await Promise.all([api.list('flashcard_decks', {}, 'name'), api.list('assessments'), api.list('tasks', { mode: 'study' }), api.list('videos'), api.list('exam_papers')])
      return { decks, assessments, tasks, videos, papers }
    },
    []
  ).data
  const recall = useLive(['quiz_questions', 'exam_papers', 'paper_attempts'], () => api.recall.overview(), []).data
  const [q, setQ] = useState('')
  const [viewing, setViewing] = useState<Material | null>(null)
  const filled = useMemo(() => new Set([...(files ?? []), ...(notes ?? [])].map((x) => x.week_id).filter((x): x is string => !!x)), [files, notes])
  if (!modules || !weeks || !files || !notes || !rest) return <div />
  const d: Data = { modules, weeks, files, notes, ...rest }
  const mod = modules.find((m) => m.id === modId) ?? null
  const go = (module?: string, week?: string): void => (modId && module === modId ? replaceRoute : navigate)({ name: 'courses', module, week })
  const weekOf = (m: Module): Week | null => currentWeek(weeks.filter((w) => w.module_id === m.id), filled)
  const questions = (m: string, w?: Week | null): number => {
    const r = recall?.modules.find((x) => x.id === m)
    return w ? (r?.weeks.filter((x) => x.week === w.number).reduce((s, x) => s + x.content + x.worksheet, 0) ?? 0) : (r?.total ?? 0)
  }
  const show = (m: Material): void => (isMade(m) ? navigate({ name: 'make', id: m.id }) : m.kind === 'html' && !isPhoneApp() ? navigate({ name: 'guide', id: m.id }) : openMaterial(m, setViewing))

  return (
    <div className="courses mx-auto max-w-6xl px-8 py-7 max-md:px-4">
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl">Courses</h1>
        <div className="relative">
          <Icon name="search" size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input className="field-boxed w-56 py-1.5 pl-8 text-sm" placeholder="Search all your modules" aria-label="Search all your modules" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <AllPages />
      </header>

      {!modules.length ? (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <h2 className="text-xl">Add your first module</h2>
          <p className="max-w-md text-sm text-muted">Then drop its slides and worksheets in. They’re sorted into weeks for you.</p>
          <button className="btn-primary" onClick={() => navigate({ name: 'modules' })}>
            Add a module
          </button>
        </div>
      ) : q.trim() ? (
        <Found q={q} d={d} onOpen={show} />
      ) : (
        <>
          <nav className="course-tabs" aria-label="Modules">
            <button className={mod ? '' : 'on'} aria-current={!mod || undefined} onClick={() => go()}>
              This week
            </button>
            {modules.map((m) => (
              <button key={m.id} className={mod?.id === m.id ? 'on' : ''} aria-current={mod?.id === m.id || undefined} onClick={() => go(m.id)}>
                <i style={{ background: m.color }} />
                {m.name}
              </button>
            ))}
          </nav>
          {mod ? (
            <ModuleView key={mod.id} m={mod} d={d} filled={filled} now={weekOf(mod)} weekId={weekId} questions={questions} onWeek={(w) => go(mod.id, w)} onOpen={show} />
          ) : (
            <ThisWeek d={d} weekOf={weekOf} questions={questions} onModule={go} onOpen={show} />
          )}
        </>
      )}
      {viewing && <MaterialViewer material={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}

/** The pages that live inside Courses, each with a pin for the menu. */
function AllPages(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const pins = usePins()
  return (
    <>
      <button ref={anchor} className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        All pages
      </button>
      {open && (
        <Popover anchor={anchor} onClose={() => setOpen(false)}>
          <div className="w-72 p-1.5 max-md:w-full">
            {INSIDE.map((p) => (
              <div key={p.id} className="flex items-center rounded-md hover:bg-line/40">
                <button className="flex min-w-0 flex-1 items-center gap-3 px-2.5 py-2 text-left" onClick={() => navigate(p.route)}>
                  <Icon name={p.icon} size={18} className="shrink-0 text-muted" />
                  <span className="min-w-0">
                    <span className="block text-sm">{p.label}</span>
                    <span className="block truncate text-[11.5px] text-muted">{p.what}</span>
                  </span>
                </button>
                <button className={`p-2.5 ${pins.includes(p.id) ? 'text-accent' : 'text-muted/60 hover:text-ink'}`} aria-pressed={pins.includes(p.id)} title={pins.includes(p.id) ? 'Take off the menu' : 'Pin to the menu'} aria-label={`Pin ${p.label} to the menu`} onClick={() => togglePin(p.id)}>
                  <Icon name="pushpin" size={15} weight={pins.includes(p.id) ? 'fill' : 'light'} />
                </button>
              </div>
            ))}
          </div>
        </Popover>
      )}
    </>
  )
}

// ---------- This week, across modules ----------

function ThisWeek({ d, weekOf, questions, onModule, onOpen }: { d: Data; weekOf: (m: Module) => Week | null; questions: (m: string, w?: Week | null) => number; onModule: (m: string, w?: string) => void; onOpen: (m: Material) => void }): React.JSX.Element {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {d.modules.map((m) => {
        const w = weekOf(m)
        const files = w ? d.files.filter((f) => f.week_id === w.id) : []
        const learn = files.filter((f) => f.category !== 'worksheet')
        const sheets = files.filter((f) => f.category === 'worksheet')
        const due = dueFor(d, m.id)[0]
        const qs = questions(m.id, w)
        return (
          <section key={m.id} className="card flex flex-col p-5">
            <button className="text-left" onClick={() => onModule(m.id, w?.id)}>
              <span className="flex items-center gap-2 text-sm text-muted">
                <i className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                {m.name}
              </span>
              <span className="mt-1 block text-xl leading-snug font-semibold hover:text-accent" style={{ fontFamily: 'var(--font-display)' }}>
                {w ? `Week ${w.number}${w.title ? `: ${w.title}` : ''}` : 'No weeks yet'}
              </span>
            </button>
            <ul className="mt-3 flex flex-1 flex-col">
              {learn.slice(0, 3).map((f) => (
                <Row key={f.id} icon="note" title={clean(f.title)} onClick={() => onOpen(f)} />
              ))}
              {sheets.slice(0, 2).map((f) => (
                <Row key={f.id} icon="pencil" title={clean(f.title)} onClick={() => onOpen(f)} />
              ))}
              {!files.length && <li className="py-1.5 text-sm text-muted">Nothing filed for this week yet.</li>}
              {files.length > 5 && (
                <li>
                  <button className="py-1.5 text-sm text-muted hover:text-ink" onClick={() => onModule(m.id, w?.id)}>
                    {files.length - 5} more
                  </button>
                </li>
              )}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line/70 pt-3 text-sm">
              {qs > 0 ? (
                <button className="btn" onClick={() => navigate({ name: 'recall', ask: { size: 'micro', modules: [m.id], weeks: w ? [w.number] : null } })}>
                  Quick quiz
                </button>
              ) : (
                <span className="text-muted">No questions yet</span>
              )}
              {due && (
                <button className="ml-auto min-w-0 truncate text-muted hover:text-ink" onClick={due.open}>
                  {due.title}, {dueIn(due.at)}
                </button>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}

type Due = { id: string; title: string; at: string; open: () => void; kind: string }
function dueFor(d: Data, moduleId: string): Due[] {
  const soon = Date.now() - 864e5
  const tasks: Due[] = d.tasks
    .filter((t) => t.module_id === moduleId && t.status !== 'done' && t.due_at && !t.parent_task_id && Date.parse(t.due_at) > soon)
    .map((t) => ({ id: t.id, title: t.title, at: t.due_at!, kind: t.labels.includes('"Assignment"') ? 'Assignment' : 'Task', open: () => (t.labels.includes('"Assignment"') ? navigate({ name: 'assignments', id: t.id }) : openTask(t.id)) }))
  const tests: Due[] = d.assessments
    .filter((a) => a.module_id === moduleId && a.due_at && Date.parse(a.due_at) > soon && a.score_pct == null)
    .map((a) => ({ id: a.id, title: a.title, at: a.due_at!, kind: a.kind, open: () => navigate({ name: 'module', id: moduleId, tab: 'assessments' }) }))
  return [...tasks, ...tests].sort((a, b) => a.at.localeCompare(b.at))
}

// ---------- One module ----------

const ALL = 'all'
function ModuleView({ m, d, filled, now, weekId, questions, onWeek, onOpen }: { m: Module; d: Data; filled: Set<string>; now: Week | null; weekId?: string; questions: (m: string, w?: Week | null) => number; onWeek: (w: string) => void; onOpen: (m: Material) => void }): React.JSX.Element {
  const weeks = d.weeks.filter((w) => w.module_id === m.id).sort((a, b) => a.number - b.number)
  const ids = new Set(weeks.map((w) => w.id))
  const all = weekId === ALL
  const w = all ? null : (weeks.find((x) => x.id === weekId) ?? now)
  const mine = <T extends { module_id: string | null }>(xs: T[]): T[] => xs.filter((x) => x.module_id === m.id)
  const files = mine(d.files).filter((f) => (w ? f.week_id === w.id : true))
  const notes = mine(d.notes).filter((x) => (w ? x.week_id === w.id : !x.title.startsWith(REFRESHER)))
  const loose = mine(d.files).filter((f) => !f.week_id || !ids.has(f.week_id))
  const guides = mine(d.files).filter((f) => f.kind === 'html' && !isMade(f))
  const made = mine(d.files).filter((f) => isMade(f) && (!w || !f.week_id || f.week_id === w.id))
  const blank = mine(d.notes).filter((x) => x.title.startsWith(REFRESHER) && (!w || !/Week \d/.test(x.title) || new RegExp(`Week ${w.number}\\b`).test(x.title)))
  const learn = files.filter((f) => f.category !== 'worksheet' && f.kind !== 'html')
  const models = forWeek([...(w ? [w] : weeks).map((x) => x.title), ...files.map((f) => f.title)].join(' · '), w ? 4 : 12)
  const sheets = files.filter((f) => f.category === 'worksheet')
  const decks = mine(d.decks)
  const papers = mine(d.papers).filter((p) => !p.notes.includes('"recall":1') && p.kind !== 'mark_scheme')
  const videos = mine(d.videos)
  const due = dueFor(d, m.id)
  const marks = mine(d.assessments).filter((a) => a.score_pct != null)
  const avg = summarize(mine(d.assessments), m.target_grade).average
  const qs = questions(m.id, w)
  const add = async (work: Promise<Material[]>): Promise<void> => {
    await track(work)
    notifyChanged('materials')
    notifyChanged('weeks')
  }
  const drop = useDrop({ moduleId: m.id, weekId: w?.id ?? null }, (work) => void add(work))

  return (
    <div {...drop.props} className={drop.over ? 'rounded-2xl ring-2 ring-accent/60' : ''}>
      <nav className="week-strip" aria-label="Weeks">
        {weeks.map((x) => (
          <WeekChip key={x.id} w={x} on={x.id === w?.id} now={x.id === now?.id} empty={!filled.has(x.id)} moduleId={m.id} onClick={() => onWeek(x.id)} />
        ))}
        <button className={all ? 'on' : ''} aria-current={all || undefined} onClick={() => onWeek(ALL)}>
          All
        </button>
      </nav>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-2xl">{w ? w.title || `Week ${w.number}` : 'Whole module'}</h2>
        {w && (
          <button className="btn" onClick={() => void openWeekNote(m.id, w.id, `Week ${w.number}${w.title ? `: ${w.title}` : ''}`)}>
            <Icon name="pen" /> Write notes
          </button>
        )}
        {!isPhoneApp() && (
          <button className="btn" onClick={() => navigate({ name: 'make', module: m.id, week: w?.id })}>
            <Icon name="spark" /> Visualise
          </button>
        )}
        <button className="btn" onClick={() => void add(api.materials.pickTo({ moduleId: m.id, weekId: w?.id ?? null }))}>
          <Icon name="upload" /> Add files
        </button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Part title="Learn" empty={!learn.length && !notes.length && !guides.length && !made.length && !blank.length && !videos.length && !models.length && 'Drop this week’s slides here.'}>
          {learn.map((f) => (
            <FileRow key={f.id} f={f} weeks={weeks} onOpen={onOpen} />
          ))}
          {notes
            .filter((x) => !x.title.startsWith(REFRESHER))
            .map((x) => (
              <Row key={x.id} icon="note" title={x.title || 'Untitled note'} drag={{ table: 'notes', id: x.id }} onClick={() => navigate({ name: 'notes', id: x.id })} />
            ))}
          {guides.map((f) => (
            <Row key={f.id} icon="book" title={clean(f.title)} side="Guide" onClick={() => onOpen(f)} />
          ))}
          {made.map((f) => (
            <Row key={f.id} icon="spark" title={f.title} side="Interactive" onClick={() => onOpen(f)} />
          ))}
          <More items={models.map((x) => ({ id: x.id, title: x.title, icon: x.sim ? 'flask' : 'cube', open: () => navigate({ name: 'explore', id: x.id }) }))} label="3D model" keep={4} />
          <More items={blank.map((x) => ({ id: x.id, title: x.title.slice(REFRESHER.length), icon: 'spark', open: () => navigate({ name: 'notes', id: x.id }) }))} label="one-minute refresher" />
          <More items={videos.map((v) => ({ id: v.id, title: v.title, icon: 'play', open: () => navigate({ name: 'video', id: v.id }) }))} label="video" />
        </Part>

        <Part title="Practise" empty={!sheets.length && !decks.length && !papers.length && !qs && 'Worksheets and quizzes for this week show here.'}>
          {qs > 0 && (
            <li className="mb-2 flex items-center gap-3">
              <button className="btn-primary" onClick={() => navigate({ name: 'recall', ask: { size: 'short', modules: [m.id], weeks: w ? [w.number] : null } })}>
                Quiz me
              </button>
              <span className="text-[13px] text-muted">{n(qs, 'question')} ready</span>
            </li>
          )}
          {sheets.map((f) => (
            <FileRow key={f.id} f={f} weeks={weeks} onOpen={onOpen} />
          ))}
          {decks.map((x) => (
            <Row key={x.id} icon="cards" title={x.name} side="Flashcards" onClick={() => navigate({ name: 'deck', id: x.id })} />
          ))}
          <More items={papers.map((p) => ({ id: p.id, title: p.title, icon: 'exam', open: () => navigate({ name: 'paper', id: p.id }) }))} label="past paper" />
        </Part>

        <Part title="Hand in" empty={!due.length && !marks.length && 'Nothing due in this module.'}>
          {due.map((x) => (
            <Row key={x.id} icon={x.kind === 'Assignment' ? 'checklist' : x.kind === 'Task' ? 'tasks' : 'flag'} title={x.title} side={dueIn(x.at)} onClick={x.open} />
          ))}
          {marks.length > 0 && (
            <li className="mt-2 border-t border-line/70 pt-2">
              <button className="flex w-full items-baseline gap-2 py-1 text-left text-sm hover:text-accent" onClick={() => navigate({ name: 'module', id: m.id, tab: 'assessments' })}>
                <span className="flex-1">Average so far</span>
                <b className="tabular-nums">{fmtPct(avg, 0)}</b>
              </button>
            </li>
          )}
        </Part>
      </div>

      {!all && loose.filter((f) => f.kind !== 'html').length > 0 && (
        <section className="card mt-4 p-5">
          <h3 className="mb-1 font-semibold">Not in a week yet</h3>
          <p className="mb-2 text-[13px] text-muted">Drag one onto a week above, or choose its week.</p>
          <ul>
            {loose
              .filter((f) => f.kind !== 'html')
              .map((f) => (
                <FileRow key={f.id} f={f} weeks={weeks} onOpen={onOpen} always />
              ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function WeekChip({ w, on, now, empty, moduleId, onClick }: { w: Week; on: boolean; now: boolean; empty: boolean; moduleId: string; onClick: () => void }): React.JSX.Element {
  const drop = useDrop({ moduleId, weekId: w.id }, (work) => void track(work).then(() => (notifyChanged('materials'), notifyChanged('weeks'))))
  return (
    <button {...drop.props} className={`${on ? 'on' : ''} ${empty ? 'empty' : ''} ${drop.over ? 'over' : ''}`} aria-current={on || undefined} title={`Week ${w.number}${w.title ? `: ${w.title}` : ''}${now ? ' (this week)' : ''}`} aria-label={`Week ${w.number}${now ? ', this week' : ''}`} onClick={onClick}>
      {w.number}
      {now && <i />}
    </button>
  )
}

function Part({ title, empty, children }: { title: string; empty: string | false; children: ReactNode }): React.JSX.Element {
  return (
    <section className="card p-5">
      <h3 className="mb-2 text-lg">{title}</h3>
      {empty ? <p className="text-sm text-muted">{empty}</p> : <ul className="flex flex-col">{children}</ul>}
    </section>
  )
}
function Row({ icon, title, side, drag, onClick }: { icon: string; title: string; side?: string; drag?: Filed; onClick: () => void }): React.JSX.Element {
  return (
    <li {...(drag ? dragProps(drag) : {})}>
      <button className="course-row" onClick={onClick} title={title}>
        <Icon name={icon} size={16} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {side && <span className="shrink-0 text-[12px] text-muted">{side}</span>}
      </button>
    </li>
  )
}
function FileRow({ f, weeks, onOpen, always }: { f: Material; weeks: Week[]; onOpen: (m: Material) => void; always?: boolean }): React.JSX.Element {
  return (
    <li className="group flex items-center" {...dragProps({ table: 'materials', id: f.id })}>
      <button className="course-row" onClick={() => onOpen(f)} title={f.file_name}>
        <Icon name={f.category === 'worksheet' ? 'pencil' : 'file'} size={16} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate">{clean(f.title)}</span>
        <span className={`shrink-0 text-[11.5px] text-muted ${always ? 'hidden' : 'group-hover:hidden'}`}>{fileType(f).label}</span>
      </button>
      <span className={`shrink-0 ${always ? '' : 'hidden group-hover:block'}`}>
        <WeekSelect item={{ table: 'materials', id: f.id }} moduleId={f.module_id!} weekId={f.week_id} weeks={weeks} className="max-w-28" />
      </span>
    </li>
  )
}
/** A few straight away, the rest behind one button. */
function More({ items, label, keep = 2 }: { items: { id: string; title: string; icon: string; open: () => void }[]; label: string; keep?: number }): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (!items.length) return null
  if (items.length > keep && !open)
    return (
      <li>
        <button className="course-row" onClick={() => setOpen(true)}>
          <Icon name={items[0].icon} size={16} className="shrink-0 text-muted" />
          <span className="flex-1">{n(items.length, label)}</span>
          <Icon name="chevron" size={13} className="text-muted" />
        </button>
      </li>
    )
  return (
    <>
      {items.map((x) => (
        <Row key={x.id} icon={x.icon} title={x.title} onClick={x.open} />
      ))}
    </>
  )
}

// ---------- Search ----------

function Found({ q, d, onOpen }: { q: string; d: Data; onOpen: (m: Material) => void }): React.JSX.Element {
  const words = q.trim().toLowerCase().split(/\s+/)
  const hit = (s: string): boolean => words.every((w) => s.toLowerCase().includes(w))
  const where = (x: { module_id: string | null; week_id?: string | null }): string => {
    const m = d.modules.find((y) => y.id === x.module_id)
    const w = d.weeks.find((y) => y.id === x.week_id)
    return [m?.name, w && `Week ${w.number}`].filter(Boolean).join(', ')
  }
  const found = [
    ...d.weeks.filter((w) => hit(`week ${w.number} ${w.title}`) && d.modules.some((m) => m.id === w.module_id)).map((w) => ({ id: w.id, icon: 'calendar', title: `Week ${w.number}${w.title ? `: ${w.title}` : ''}`, side: where(w), open: () => navigate({ name: 'courses', module: w.module_id, week: w.id }) })),
    ...d.files.filter((f) => hit(`${f.title} ${f.file_name}`)).map((f) => ({ id: f.id, icon: f.category === 'worksheet' ? 'pencil' : 'file', title: clean(f.title), side: where(f), open: () => onOpen(f) })),
    ...d.notes.filter((x) => hit(x.title) || (q.trim().length > 3 && hit(x.plain_text))).map((x) => ({ id: x.id, icon: 'note', title: x.title || 'Untitled note', side: where(x), open: () => navigate({ name: 'notes', id: x.id }) })),
    ...d.decks.filter((x) => hit(x.name)).map((x) => ({ id: x.id, icon: 'cards', title: x.name, side: where(x), open: () => navigate({ name: 'deck', id: x.id }) })),
    ...d.papers.filter((p) => !p.notes.includes('"recall":1') && hit(p.title)).map((p) => ({ id: p.id, icon: 'exam', title: p.title, side: where(p), open: () => navigate({ name: 'paper', id: p.id }) })),
    ...d.videos.filter((v) => hit(v.title)).map((v) => ({ id: v.id, icon: 'play', title: v.title, side: where(v), open: () => navigate({ name: 'video', id: v.id }) }))
  ]
  return (
    <section className="card p-5">
      {!found.length && <p className="text-sm text-muted">Nothing called “{q.trim()}”. Ctrl+K searches the whole app.</p>}
      <ul>
        {found.slice(0, 60).map((x) => (
          <Row key={x.id} icon={x.icon} title={x.title} side={x.side} onClick={x.open} />
        ))}
      </ul>
      {found.length > 60 && <p className="mt-2 text-sm text-muted">{found.length - 60} more. Add a word to narrow it down.</p>}
    </section>
  )
}

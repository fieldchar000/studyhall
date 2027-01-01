// Parts only the phone shows: "Ask in Claude" (hands the question to the normal Claude app), and the sheet that files
// whatever another app shared to this one.

import { useEffect, useState } from 'react'
import { youtubeParts } from '@shared/links'
import type { Material, Module, Week } from '@shared/types'
import { Icon, Modal } from '@/components/ui'
import { saveMarkdown } from '@/components/StudyChat'
import { currentWeek } from '@/lib/courses'
import { api, db, notifyChanged, useLive } from '@/lib/data'
import { navigate } from '@/lib/nav'
import { phoneApp } from '@/lib/platform'

export function AskInClaude({ text, className = 'btn' }: { text: string; className?: string }): React.JSX.Element | null {
  const app = phoneApp()
  const [error, setError] = useState('')
  if (!app?.askClaude) return null
  return (
    <button className={className} onClick={() => void app.askClaude(text.slice(0, 12_000)).catch(() => setError('Couldn’t open Claude'))}>
      <Icon name="chat" /> {error || 'Ask in Claude'}
    </button>
  )
}

type Shared = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof phoneApp>>['takeShared']>>>
const WORKSHEET = /worksheet|tutorial|exercise|practice|questions?|quiz|\bws\b/i

/** Where it most likely belongs: a module named in it, or the class you've just had. */
function guess(words: string, modules: Module[], lastClass: string | null): string {
  const t = ` ${words.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `
  const has = (s: string): boolean => s.trim().length > 2 && t.includes(` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `)
  const named = modules.find((m) => has(m.code)) ?? modules.find((m) => has(m.name)) ?? modules.find((m) => m.name.split(/\s+/).some((w) => w.length > 5 && has(w)))
  return named?.id ?? lastClass ?? ''
}

export function ShareSheet(): React.JSX.Element | null {
  const [got, setGot] = useState<Shared | null>(null)
  const [mod, setMod] = useState('')
  const [week, setWeek] = useState('')
  const [sheet, setSheet] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const d = useLive(['modules', 'weeks', 'timetable_slots'], async () => {
    const [modules, weeks, slots] = await Promise.all([api.list('modules', { archived: 0 }, 'sort'), api.list('weeks', {}, 'number'), api.list('timetable_slots')])
    return { modules, weeks, slots }
  }, []).data

  useEffect(() => {
    const look = (): void => void phoneApp()?.takeShared?.().then((s) => s && (s.text.trim() || s.files.length || s.errors.length) && setGot(s)).catch(() => {})
    window.addEventListener('studyhall:shared', look)
    look()
    return () => window.removeEventListener('studyhall:shared', look)
  }, [])
  const link = got && !got.files.length ? (/https?:\/\/\S+/.exec(got.text)?.[0] ?? null) : null
  const video = link ? youtubeParts(link) : null
  useEffect(() => {
    if (!got || !d) return
    const now = new Date()
    const wd = ((now.getDay() + 6) % 7) + 1
    const hhmm = now.toTimeString().slice(0, 5)
    const last = d.slots.filter((s) => s.weekday === wd && s.start_time <= hhmm).sort((a, b) => b.start_time.localeCompare(a.start_time))[0]
    const words = [got.subject, got.text.slice(0, 400), ...got.files.map((f) => f.name)].join(' ')
    const m = guess(words, d.modules, last?.module_id ?? null)
    setMod(m)
    setWeek(weekFor(words, m, d.weeks))
    setSheet(WORKSHEET.test(words))
    setTitle(got.subject || (link ? new URL(link).hostname.replace(/^www\./, '') : got.text.split('\n')[0]).slice(0, 90))
    setError(got.errors.join(' '))
  }, [got, !!d]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!got || !d) return null

  const save = async (): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      if (got.files.length) {
        const ms: Material[] = await api.materials.importTo({ moduleId: mod || null, weekId: week || null, category: sheet ? 'worksheet' : 'notes' } as Parameters<typeof api.materials.importTo>[0], got.files.map((f) => f.path))
        // (sent up, so the laptop gets it too)
        for (const m of ms) await api.update('materials', m.id, { sync_file: 1 })
        if (!ms.length) throw new Error('That file couldn’t be saved.')
        notifyChanged('materials')
      } else if (video && link) {
        const info = await api.embed.lookup(link).catch(() => null)
        await api.create('videos', { url: link, youtube_id: video.id, title: info?.title || title || 'YouTube video', author: info?.author ?? '', thumbnail_url: info?.thumbnail_url ?? null, start_seconds: video.start, mode: 'study', module_id: mod || null })
        notifyChanged('videos')
      } else {
        const n = await saveMarkdown(title || 'Shared note', got.text, mod || null)
        if (week) await db.update('notes', n.id, { week_id: week })
      }
      setGot(null)
      navigate(mod ? { name: 'courses', module: mod, week: week || undefined } : { name: 'materials' })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That couldn’t be saved.')
    } finally {
      setBusy(false)
    }
  }
  const weeks = d.weeks.filter((w) => w.module_id === mod)
  return (
    <Modal title="Save to a module" onClose={() => setGot(null)}>
      <div className="flex flex-col gap-3 p-4">
        {got.files.length > 0 ? (
          <ul className="text-sm">
            {got.files.map((f) => (
              <li key={f.path} className="flex items-center gap-2 py-1">
                <Icon name="file" className="shrink-0 text-muted" /> <span className="min-w-0 truncate">{f.name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <input className="field-boxed w-full py-2 text-sm" aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <p className="line-clamp-4 text-[13px] break-words text-muted">{got.text}</p>
          </>
        )}
        <select
          className="field-boxed w-full py-2 text-sm"
          aria-label="Module"
          value={mod}
          onChange={(e) => {
            setMod(e.target.value)
            setWeek(weekFor('', e.target.value, d.weeks))
          }}
        >
          <option value="">No module yet</option>
          {d.modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        {weeks.length > 0 && !video && (
          <select className="field-boxed w-full py-2 text-sm" aria-label="Week" value={week} onChange={(e) => setWeek(e.target.value)}>
            <option value="">No week</option>
            {weeks.map((w) => (
              <option key={w.id} value={w.id}>
                Week {w.number}
                {w.title ? `: ${w.title}` : ''}
              </option>
            ))}
          </select>
        )}
        {got.files.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sheet} onChange={(e) => setSheet(e.target.checked)} /> It’s a worksheet
          </label>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <button className="btn-primary justify-center" disabled={busy || (!got.files.length && !got.text.trim())} onClick={() => void save()}>
          {busy ? 'Saving…' : video ? 'Save the video' : got.files.length ? 'Save' : link ? 'Save the link' : 'Save as a note'}
        </button>
      </div>
    </Modal>
  )
}
function weekFor(words: string, moduleId: string, weeks: Week[]): string {
  const mine = weeks.filter((w) => w.module_id === moduleId)
  const n = Number(/(?:^|[^a-z])(?:week|wk|w)[\s_-]*0?(\d{1,2})(?![0-9])/i.exec(words)?.[1] ?? 0)
  return (mine.find((w) => w.number === n) ?? currentWeek(mine, new Set()))?.id ?? ''
}

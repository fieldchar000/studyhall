// The Claude chat over whatever you're studying (Ctrl+J): a window you can move, resize, pin to the side or shrink. It knows the page and what you highlighted;
// an answer can be kept as a note or turned into quiz questions. "Mind went blank" gives a one-minute refresher, kept
// as a note so it's on your phone too. (main/studyChat.ts; PC only, where Claude runs)

import { useEffect, useMemo, useRef, useState } from 'react'
import { generateHTML, generateJSON } from '@tiptap/core'
import { marked } from 'marked'
import type { Module, Note } from '@shared/types'
import type { ChatContext, ChatThread, ChatTurn } from '../../../main/studyChat'
import { api, db, useLive } from '@/lib/data'
import { docToNote } from '@/lib/importDoc'
import { make, wantsPage } from '@/lib/maker'
import { navigate, useRoute } from '@/lib/nav'
import { NOTE_EXTENSIONS } from '@/lib/noteSchema'
import { isPhoneApp } from '@/lib/platform'
import { askInChat, chatContext, openChat, pinChat, setSelection, shrinkChat, toggleChat, useChatState, wentBlank } from '@/lib/studyChat'
import { ModelPick, UsageBars, useChatModel, useFloating } from './ChatWindow'
import { Icon } from './ui'

/** Markdown shown safely: through the notes' own format, which drops anything that isn't text, lists or tables. */
export function Markdown({ text }: { text: string }): React.JSX.Element {
  const html = useMemo(() => {
    try {
      return generateHTML(generateJSON(marked.parse(text, { async: false }), NOTE_EXTENSIONS), NOTE_EXTENSIONS)
    } catch {
      return ''
    }
  }, [text])
  return html ? <div className="chat-md" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="whitespace-pre-wrap">{text}</p>
}

export const REFRESHER = 'Refresher: '
/** Keeps markdown as a note (synced, so it's on the phone). */
export async function saveMarkdown(title: string, text: string, moduleId: string | null): Promise<Note> {
  const n = await docToNote({ name: `${title}.md`, ext: 'md', data: new TextEncoder().encode(text) })
  return db.create('notes', { mode: 'study', title, content: n.content, plain_text: text, module_id: moduleId })
}
export const refresherTopic = (c: Pick<ChatContext, 'title' | 'section'>): string => (c.section && c.section !== c.title ? `${c.section} (${c.title})` : c.title).slice(0, 110)

type Item = ChatTurn & { refresher?: string; note?: string; used?: string }

export function StudyChat(): React.JSX.Element | null {
  const route = useRoute()
  const st = useChatState()
  // Not over PoliteMall: that's the school's own site.
  const off = isPhoneApp() || route.name === 'politemall' || route.name === 'oculus'
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        if (!off) toggleChat()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [off])
  if (off) return null
  return (
    <>
      <AskChip />
      {st.open && <Panel />}
    </>
  )
}

/** The little "Ask Claude" that appears by text you highlight on a page or in an open file. */
function AskChip(): React.JSX.Element | null {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const { selection, place } = useChatState()
  useEffect(() => {
    const up = (e: MouseEvent): void => {
      if ((e.target as Element | null)?.closest?.('.study-chat, .ask-chip')) return
      setTimeout(() => {
        const sel = window.getSelection()
        const t = sel?.toString().trim() ?? ''
        const el = sel?.anchorNode?.parentElement
        if (t.length < 4 || !sel?.rangeCount || !el?.closest('main, [data-modal]') || el.closest('input, textarea')) {
          setAt(null)
          if (!t) setSelection('')
          return
        }
        const r = sel.getRangeAt(0).getBoundingClientRect()
        setSelection(t.slice(0, 4000))
        setAt({ x: Math.min(window.innerWidth - 230, Math.max(8, r.left)), y: Math.min(window.innerHeight - 50, r.bottom + 8) })
      }, 10)
    }
    const hide = (): void => setAt(null)
    window.addEventListener('mouseup', up)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.removeEventListener('mouseup', up)
      window.removeEventListener('scroll', hide, true)
    }
  }, [])
  if (!at || !selection || place?.read) return null
  return <AskButtons x={at.x} y={at.y} done={() => setAt(null)} />
}
export function AskButtons({ x, y, done }: { x: number; y: number; done: () => void }): React.JSX.Element {
  const go = (q: string) => (): void => {
    askInChat(q)
    done()
  }
  return (
    <div className="ask-chip" style={{ left: x, top: y }} onMouseDown={(e) => e.preventDefault()}>
      <button onClick={go('Explain this simply.')}>
        <Icon name="spark" size={14} /> Explain this
      </button>
      <button
        onClick={() => {
          openChat()
          done()
        }}
      >
        Ask…
      </button>
    </div>
  )
}

// Kept while the panel is closed: the conversation, and which requests from elsewhere it has already taken.
const kept: { thread: string | null; items: Item[] } = { thread: null, items: [] }
const seen = { ask: 0, blank: 0 }

function Panel(): React.JSX.Element {
  const st = useChatState()
  const [thread, setThread] = useState<string | null>(kept.thread)
  const [items, setItems] = useState<Item[]>(kept.items)
  useEffect(() => void Object.assign(kept, { thread, items }), [thread, items])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<{ tag: string; got: string; what: string } | null>(null)
  const [error, setError] = useState('')
  const [list, setList] = useState<{ id: string; title: string; at: number }[] | null>(null)
  const modules = useLive(['modules'], () => api.list('modules', { archived: 0 }), []).data ?? []
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const busyRef = useRef(false)
  const win = useRef<HTMLElement>(null)
  const floating = useFloating(win, !st.side && !st.min)
  const [model, setModel] = useChatModel()

  useEffect(() => void box.current?.focus(), [])
  useEffect(() => api.chat.onText((tag, t) => setBusy((b) => (b?.tag === tag ? { ...b, got: b.got + t } : b))), [])
  useEffect(() => void end.current?.scrollIntoView({ block: 'end' }), [items.length, busy?.got]) // (void: it returns a promise in newer Chromes)

  const start = (what: string): string | null => {
    if (busyRef.current) return null
    busyRef.current = true
    setError('')
    const tag = `t${Date.now().toString(36)}`
    setBusy({ tag, got: '', what })
    return tag
  }
  const stop = (): void => {
    busyRef.current = false
    setBusy(null)
  }
  const ask = async (q: string): Promise<void> => {
    if (!q.trim()) return
    // "Visualise osmosis for me": that's a page, not a chat answer.
    if (wantsPage(q)) {
      setText('')
      const c = await chatContext()
      navigate({ name: 'make', ask: q.trim(), module: c.moduleId ?? undefined })
      return void make({ ask: q.trim(), moduleId: c.moduleId ?? null, weekId: null, model })
    }
    const tag = start('Thinking…')
    if (!tag) return
    try {
      const c = await chatContext()
      setItems((x) => [...x, { who: 'me', text: q.trim(), quote: c.selection?.slice(0, 400) || undefined, at: Date.now() }])
      setText('')
      const before = (await api.claude.status()).usage
      const t: ChatThread = await api.chat.ask(tag, thread, q, c, model)
      const said = t.turns[t.turns.length - 1]
      setThread(t.id)
      setItems((x) => [...x, said])
      setSelection('')
      // What it took, read off your real meter (it moves in whole points).
      void api.claude.refreshUsage().then((s) => {
        const a = before?.fiveHour
        const b = s.usage?.fiveHour
        if (a == null || b == null || b < a) return
        setItems((x) => x.map((i) => (i.at === said.at && i.who === 'claude' ? { ...i, used: b - a < 1 ? 'under 1%' : `${Math.round(b - a)}%` } : i)))
      })
    } catch (e) {
      setError(clean(e))
      setItems((x) => (x[x.length - 1]?.who === 'me' ? x.slice(0, -1) : x))
      setText(q)
    } finally {
      stop()
    }
  }
  /** The refresher kept from last time straight away; a new one when there's none (or `fresh`). */
  const blank = async (fresh = false): Promise<void> => {
    const tag = start('Bringing it back…')
    if (!tag) return
    try {
      const c = await chatContext()
      const title = REFRESHER + refresherTopic(c)
      const old = (await api.list('notes', { mode: 'study' })).find((n) => n.title === title)
      if (old && !fresh) {
        setItems((x) => [...x, { who: 'claude', text: old.plain_text, at: Date.now(), refresher: title, note: old.id }])
        return
      }
      const out = await api.chat.refresher(tag, c)
      if (old) await db.remove('notes', old.id)
      const n = await saveMarkdown(title, out, c.moduleId ?? null)
      setItems((x) => [...x, { who: 'claude', text: out, at: Date.now(), refresher: title, note: n.id }])
    } catch (e) {
      setError(clean(e))
    } finally {
      stop()
    }
  }
  // Asked from somewhere else (highlighted text, the guide's button).
  useEffect(() => {
    if (st.ask && st.ask.n !== seen.ask) {
      seen.ask = st.ask.n
      void ask(st.ask.q)
    }
    if (st.blank && st.blank !== seen.blank) {
      seen.blank = st.blank
      void blank()
    }
  }, [st.ask, st.blank]) // eslint-disable-line react-hooks/exhaustive-deps

  const openThread = async (id: string): Promise<void> => {
    const t = await api.chat.thread(id)
    setList(null)
    if (!t) return
    setThread(t.id)
    setItems(t.turns)
  }
  const fresh = (): void => {
    setThread(null)
    setItems([])
    setList(null)
    setError('')
    box.current?.focus()
  }

  if (st.min)
    return (
      <button className="chat-bubble" aria-label="Open the chat" title="Open the chat (Ctrl+J)" onClick={() => shrinkChat(false)}>
        <Icon name="chat" size={22} />
        {busy && <i />}
      </button>
    )
  return (
    <aside ref={win} className={`study-chat ${st.side ? '' : 'floating'}`} style={floating.style} aria-label="Chat with Claude" data-still>
      <header {...floating.handle}>
        <b className="min-w-0 flex-1 truncate">{st.place ? st.place.title : 'Ask Claude'}</b>
        <button title="Earlier chats" aria-label="Earlier chats" onClick={() => (list ? setList(null) : void api.chat.threads().then(setList))}>
          <Icon name="list" size={16} />
        </button>
        <button title="New chat" aria-label="New chat" onClick={fresh}>
          <Icon name="plus" size={16} />
        </button>
        <button title={st.side ? 'Let it float' : 'Pin to the side'} aria-label={st.side ? 'Let it float' : 'Pin to the side'} onClick={() => pinChat(!st.side)}>
          <Icon name={st.side ? 'popout' : 'sidebar'} size={16} />
        </button>
        <button title="Shrink to a button" aria-label="Shrink to a button" onClick={() => shrinkChat()}>
          <Icon name="minus" size={16} />
        </button>
        <button title="Close (Ctrl+J)" aria-label="Close" onClick={() => openChat(false)}>
          <Icon name="x" size={16} />
        </button>
      </header>
      <UsageBars model={<ModelPick value={model} onChange={setModel} />} />
      {list ? (
        <div className="study-chat-log">
          {!list.length && <p className="text-muted">No earlier chats yet.</p>}
          {list.map((t) => (
            <div key={t.id} className="flex items-center gap-1">
              <button className="min-w-0 flex-1 truncate rounded-md px-2 py-2 text-left hover:bg-white/5" onClick={() => void openThread(t.id)}>
                {t.title}
              </button>
              <button className="p-2 text-muted hover:text-danger" aria-label={`Delete “${t.title}”`} title="Delete this chat" onClick={() => void api.chat.remove(t.id).then(() => api.chat.threads().then(setList))}>
                <Icon name="trash" size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="study-chat-log">
          {!items.length && !busy && (
            <div className="m-auto flex max-w-[260px] flex-col gap-2 text-center text-muted">
              <p>Ask about what’s on your screen, or highlight something first.</p>
              {['Explain this page simply', 'Quiz me on this, one question at a time', 'What would an exam ask about this?'].map((q) => (
                <button key={q} className="btn justify-center" onClick={() => void ask(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {items.map((t, i) => (t.who === 'me' ? <Mine key={i} t={t} /> : <Answer key={i} t={t} modules={modules} moduleId={st.place?.moduleId ?? null} title={items[i - 1]?.text ?? ''} onFresh={t.refresher ? () => void blank(true) : undefined} />))}
          {busy && <div className="chat-claude">{busy.got ? <Markdown text={busy.got} /> : <span className="text-muted">{busy.what}</span>}</div>}
          {error && (
            <p className="text-[13px] text-danger">
              {error}
              {/sign/i.test(error) && (
                <button className="ml-2 underline" onClick={() => navigate({ name: 'nova' })}>
                  Open Nova
                </button>
              )}
            </p>
          )}
          <div ref={end} />
        </div>
      )}
      <footer>
        {st.selection && (
          <div className="chat-quote">
            <span className="min-w-0 flex-1 truncate">“{st.selection}”</span>
            <button aria-label="Don’t include the highlighted text" onClick={() => setSelection('')}>
              <Icon name="x" size={12} />
            </button>
          </div>
        )}
        <textarea
          ref={box}
          rows={2}
          value={text}
          placeholder={st.selection ? 'Ask about the highlighted text' : 'Ask about this page'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void ask(text || (st.selection ? 'Explain this simply.' : ''))
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              openChat(false)
            }
          }}
        />
        <div className="flex items-center gap-2">
          <button className="btn flex-1 justify-center" disabled={!!busy} onClick={wentBlank} title="A one-minute refresher on what’s on screen, kept for your phone">
            My mind went blank
          </button>
          <button className="btn-primary" disabled={!!busy || (!text.trim() && !st.selection)} onClick={() => void ask(text || 'Explain this simply.')}>
            Ask
          </button>
        </div>
      </footer>
    </aside>
  )
}
const clean = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

function Mine({ t }: { t: Item }): React.JSX.Element {
  return (
    <div className="chat-me">
      {t.quote && <div className="mb-1 line-clamp-2 border-l-2 border-white/25 pl-2 text-[12px] opacity-75">{t.quote}</div>}
      {t.text}
    </div>
  )
}
/** An answer, and what you can do with it: keep it, or be quizzed on it. */
function Answer({ t, title, modules, moduleId, onFresh }: { t: Item; title: string; modules: Module[]; moduleId: string | null; onFresh?: () => void }): React.JSX.Element {
  const [said, setSaid] = useState('')
  const [note, setNote] = useState<string | null>(t.note ?? null)
  const [pick, setPick] = useState(false)
  const name = (t.refresher?.slice(REFRESHER.length) ?? title).slice(0, 80) || 'From a chat'
  const keep = async (): Promise<void> => {
    if (note) return navigate({ name: 'notes', id: note })
    const n = await saveMarkdown(name, t.text, moduleId)
    setNote(n.id)
  }
  const quiz = async (mod: string | null): Promise<void> => {
    if (!mod) return setPick(true)
    setPick(false)
    setSaid('Writing questions…')
    try {
      const n = await api.chat.quiz(t.text, name, mod)
      setSaid(n ? `${n} questions added to your quizzes.` : 'Nothing in this to ask about.')
    } catch (e) {
      setSaid(clean(e))
    }
  }
  return (
    <div className="chat-claude">
      {t.refresher && <div className="label-caps mb-1">{t.refresher.slice(REFRESHER.length)}</div>}
      <Markdown text={t.text} />
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
        <button className="hover:text-ink" onClick={() => void keep()}>
          {note ? 'Open note' : 'Save to notes'}
        </button>
        <button className="hover:text-ink" onClick={() => void quiz(moduleId)}>
          Quiz me on this
        </button>
        {onFresh && (
          <button className="hover:text-ink" onClick={onFresh}>
            New version
          </button>
        )}
        {said && <span>{said}</span>}
        {t.used && <span title="Read off your real meter, so other Claude use at the same moment counts too">{t.used} of this 5 hours</span>}
      </div>
      {pick && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="text-muted">Which module?</span>
          {modules.map((m) => (
            <button key={m.id} className="pick" onClick={() => void quiz(m.id)}>
              {m.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

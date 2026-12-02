import { BrowserWindow, screen, type WebContents, type WebFrameMain } from 'electron'
import { findCourse, LMS, lockDown, PART, schoolData, type SchoolCourse } from './politemall'
import type { SavedQuiz } from '@shared/types'
import { politeView, politeViewVisible } from './politePage'
import { upsertSavedQuiz } from './politeQuizStore'

export const MAX_CONCURRENT_QUIZZES = 4

export type QuizImage = { label: string; data: string; qid?: string }
export type QuizResult = { text: string; images?: QuizImage[] }

type ScrapedSelectControl = {
  id: string
  label: string
  value: string
  options: { value: string; label: string; selected?: boolean }[]
}

type ScrapedTextControl = {
  id: string
  label: string
  value: string
}

type ScrapedQuestion = {
  qid: string
  prompt: string
  kind: 'radio' | 'checkbox' | 'text' | 'select' | 'richtext'
  hasImage: boolean
  options?: { id: string; label: string; checked?: boolean }[]
  selects?: ScrapedSelectControl[]
  inputs?: ScrapedTextControl[]
  value?: string
}

type QuizSession = {
  id: string
  source: 'view' | 'win'
  win: BrowserWindow | null
  wc: WebContents
  courseName: string
  title: string
  quizKey: string
  record: SavedQuiz
  lastScraped: ScrapedQuestion[]
  submitted: boolean
  lastTouched: number
}

const sessions = new Map<string, QuizSession>()
let nextSessionNum = 1
let lastSessionId: string | null = null

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const START_BUTTON_PATTERNS = [
  '^start\\s*quiz',
  '^continue\\s*quiz',
  '^resume\\s*quiz',
  '^start\\s*attempt',
  '^continue\\s*attempt'
]

function isAttemptUrl(url: string): boolean {
  return /\/d2l\/lms\/quizzing\/user\/attempt\//i.test(url)
}

function isQuizSummaryOrAttemptUrl(url: string): boolean {
  return /\/d2l\/lms\/quizzing\/user\/(?:attempt|quiz_summary|quiz_start)/i.test(url)
}

function isSubmissionResultUrl(url: string): boolean {
  return /\/d2l\/lms\/quizzing\/user\/(?:quiz_submissions|attempt_view)/i.test(url)
}

function attemptKeyFromUrl(url: string): string {
  try {
    const u = new URL(url)
    const qi = u.searchParams.get('qi') || ''
    const ou = u.searchParams.get('ou') || ''
    const ai = u.searchParams.get('ai') || ''
    if (qi || ai) return `url:${ou}:${qi}:${ai}`
    return `url:${u.origin}${u.pathname}`
  } catch {
    return `url:${url}`
  }
}

function pruneDeadSessions(): void {
  for (const [id, s] of sessions) {
    if (s.wc.isDestroyed() || (s.win && s.win.isDestroyed())) {
      sessions.delete(id)
      if (lastSessionId === id) lastSessionId = null
    }
  }
}

function activeUnsubmittedSessions(): QuizSession[] {
  pruneDeadSessions()
  return [...sessions.values()]
    .filter((s) => !s.submitted && !s.wc.isDestroyed())
    .sort((a, b) => b.lastTouched - a.lastTouched)
}

function createQuizWin(slotIdx: number, title: string): BrowserWindow {
  lockDown()
  const area = screen.getPrimaryDisplay().workArea
  const width = Math.min(1140, Math.max(860, Math.floor(area.width * 0.72)))
  const height = Math.min(820, Math.max(660, Math.floor(area.height * 0.84)))
  const offsetX = (slotIdx % MAX_CONCURRENT_QUIZZES) * 44
  const offsetY = (slotIdx % MAX_CONCURRENT_QUIZZES) * 36
  const x = Math.min(area.x + area.width - width, area.x + 28 + offsetX)
  const y = Math.min(area.y + area.height - height, area.y + 28 + offsetY)

  const w = new BrowserWindow({
    width,
    height,
    x,
    y,
    title: title ? `PoliteMall Quiz — ${title}` : 'PoliteMall Quiz',
    autoHideMenuBar: true,
    webPreferences: {
      partition: PART,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(LMS)) void w.webContents.loadURL(url)
    return { action: 'deny' }
  })
  return w
}

function resolveSession(sessionId?: string): QuizSession | null {
  pruneDeadSessions()
  if (sessionId) {
    const clean = sessionId.trim()
    const hit = sessions.get(clean)
    if (hit && !hit.wc.isDestroyed()) return hit
    return null
  }
  if (lastSessionId) {
    const last = sessions.get(lastSessionId)
    if (last && !last.submitted && !last.wc.isDestroyed()) return last
  }
  const active = activeUnsubmittedSessions()
  if (active.length) return active[0]

  // Fallback: if the user has a quiz open in the visible PoliteMall tab
  const pv = politeView()
  if (pv && !pv.webContents.isDestroyed() && politeViewVisible() && isQuizSummaryOrAttemptUrl(pv.webContents.getURL())) {
    const existingView = [...sessions.values()].find((s) => s.source === 'view' && !s.wc.isDestroyed())
    if (existingView) return existingView
  }
  return null
}

/** Label of currently active PoliteMall quiz(zes) for Claude activity logging. */
export function currentPoliteQuizLabel(): string | null {
  const active = activeUnsubmittedSessions()
  if (!active.length) return null
  if (active.length === 1) return active[0].title
  return `${active.length} quizzes (${active.map((s) => s.title).join(', ').slice(0, 80)})`
}

/** True ONLY while an unsubmitted PoliteMall quiz attempt is actually in progress. */
export function isPoliteQuizActive(): boolean {
  pruneDeadSessions()
  for (const s of sessions.values()) {
    if (s.submitted || s.wc.isDestroyed()) continue
    const url = s.wc.getURL()
    if (isSubmissionResultUrl(url)) {
      s.submitted = true
      continue
    }
    if (isQuizSummaryOrAttemptUrl(url)) {
      if (s.source === 'view' && !politeViewVisible()) continue
      return true
    }
  }
  const pv = politeView()
  if (pv && !pv.webContents.isDestroyed() && politeViewVisible() && isAttemptUrl(pv.webContents.getURL())) {
    return true
  }
  return false
}

export function listPoliteQuizzes(): { text: string } {
  pruneDeadSessions()
  const all = [...sessions.values()].sort((a, b) => b.lastTouched - a.lastTouched)
  if (!all.length) {
    return { text: 'No PoliteMall quiz sessions are currently open.' }
  }
  const lines = all.map(
    (s) =>
      `- [${s.id}] ${s.title} (${s.submitted ? 'submitted' : 'in progress'}, ${s.record.questions.length} Qs scraped, url: ${s.wc.getURL()})`
  )
  return {
    text: `Open PoliteMall quiz sessions (${activeUnsubmittedSessions().length}/${MAX_CONCURRENT_QUIZZES} active):\n${lines.join('\n')}`
  }
}

async function evalAllFrames<T>(wc: WebContents, buildCode: (frameIdx: number) => string): Promise<{ frame: WebFrameMain; result: T }[]> {
  const out: { frame: WebFrameMain; result: T }[] = []
  if (wc.isDestroyed()) return out
  const frames = wc.mainFrame.framesInSubtree
  for (let i = 0; i < frames.length; i++) {
    try {
      const result = (await frames[i].executeJavaScript(buildCode(i), true)) as T
      out.push({ frame: frames[i], result })
    } catch {
      /* cross-origin or detached frame */
    }
  }
  return out
}

/** Captures a JPEG base64 screenshot directly from any Studyhall/PoliteMall WebContents. */
async function captureWcJpeg(wc: WebContents, win?: BrowserWindow | null): Promise<string | null> {
  if (wc.isDestroyed()) return null
  const grab = async (): Promise<string | null> => {
    const raw = await wc.capturePage()
    if (raw.isEmpty()) return null
    const { width } = raw.getSize()
    const img = width > 1280 ? raw.resize({ width: 1280 }) : raw
    return img.toJPEG(82).toString('base64')
  }
  try {
    const first = await grab()
    if (first) return first
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.showInactive()
      await sleep(180)
      return await grab()
    }
    return null
  } catch {
    return null
  }
}

type ScrollMetric = { found: boolean; height: number; top: number; bottom: number; vh: number; scrollH: number }

async function scrollToQuestion(wc: WebContents, qid: string, block: 'start' | 'center' | 'end' = 'start'): Promise<ScrollMetric | null> {
  const js = `(() => {
    const findQ = (root) => {
      const direct = root.querySelector('[data-sh-q="' + ${JSON.stringify(qid)} + '"]')
      if (direct) return direct
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const hit = findQ(el.shadowRoot)
          if (hit) return hit
        }
      }
      return null
    }
    const el = findQ(document)
    if (!el) return { found: false, height: 0, top: 0, bottom: 0, vh: 0, scrollH: 0 }
    try { window.frameElement?.scrollIntoView({ block: ${JSON.stringify(block)}, inline: 'nearest' }) } catch {}
    el.scrollIntoView({ block: ${JSON.stringify(block)}, inline: 'nearest' })
    if (${JSON.stringify(block)} === 'end') {
      window.scrollBy(0, 160)
      let p = el.parentElement
      while (p) {
        if (p.scrollHeight > p.clientHeight + 4) {
          p.scrollTop += 160
          break
        }
        p = p.parentElement
      }
    }
    const r = el.getBoundingClientRect()
    return {
      found: true,
      height: Math.round(r.height),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      vh: Math.round(window.innerHeight || 0),
      scrollH: Math.round(document.documentElement?.scrollHeight || 0)
    }
  })()`
  const hits = await evalAllFrames<ScrollMetric>(wc, () => js)
  return hits.find((h) => h.result?.found)?.result ?? null
}

/** Captures 1-3 overlapping views of a question so tall diagrams and bottom options are never cut off. */
async function captureQuestionShots(wc: WebContents, qid: string, prefix: string, win?: BrowserWindow | null): Promise<QuizImage[]> {
  const out: QuizImage[] = []
  const mainH = Number(await wc.mainFrame.executeJavaScript('window.innerHeight', true).catch(() => 750)) || 750

  const top = await scrollToQuestion(wc, qid, 'start')
  await sleep(280)
  const first = await captureWcJpeg(wc, win)
  if (!first) return out

  const vh = top ? Math.min(top.vh || mainH, mainH) : mainH
  const cutOff = !top || top.bottom > vh - 90 || top.height > Math.max(360, vh - 160) || top.scrollH > vh + 80
  if (!cutOff) {
    out.push({ label: `${prefix} ${qid}`, data: first, qid })
    return out
  }

  out.push({ label: `${prefix} ${qid} (top)`, data: first, qid })

  if (top && top.height > Math.max(740, (vh - 120) * 1.65)) {
    await scrollToQuestion(wc, qid, 'center')
    await sleep(280)
    const mid = await captureWcJpeg(wc, win)
    if (mid) out.push({ label: `${prefix} ${qid} (middle)`, data: mid, qid })
  }

  const botMetric = await scrollToQuestion(wc, qid, 'end')
  await sleep(280)
  if (!top || !botMetric || Math.abs(botMetric.top - top.top) > 30 || top.bottom > vh - 90) {
    const bot = await captureWcJpeg(wc, win)
    if (bot) out.push({ label: `${prefix} ${qid} (bottom)`, data: bot, qid })
  }

  return out
}

async function clickButton(wc: WebContents, patterns: string[], dialogOnly = false): Promise<string | null> {
  const js = `(() => {
    const res = ${JSON.stringify(patterns)}.map((p) => new RegExp(p, 'i'))
    const dialogOnly = ${JSON.stringify(dialogOnly)}
    const isVisible = (el) => {
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }
    const walk = (root) => {
      const els = [...root.querySelectorAll('button, d2l-button, input[type="button"], input[type="submit"], a.d2l-button')]
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) els.push(...walk(el.shadowRoot))
      }
      return els
    }
    const inDialog = (el) => {
      let cur = el
      while (cur) {
        if (cur.nodeType === 1) {
          const tag = (cur.tagName || '').toUpperCase()
          const role = (cur.getAttribute?.('role') || '').toLowerCase()
          const cls = typeof cur.className === 'string' ? cur.className : ''
          if (
            tag === 'DIALOG' ||
            tag === 'D2L-DIALOG' ||
            tag === 'D2L-DIALOG-CONFIRM' ||
            role === 'dialog' ||
            role === 'alertdialog' ||
            /(?:^|\\s)(?:d2l-dialog|ddial_o|vui-dialog|modal)(?:\\s|$)/i.test(cls)
          ) {
            return true
          }
        }
        cur = cur.parentElement || cur.getRootNode?.()?.host || null
      }
      return false
    }
    for (const el of walk(document)) {
      if (!isVisible(el)) continue
      if (dialogOnly && !inDialog(el)) continue
      const label = (el.innerText || el.textContent || el.value || el.getAttribute('text') || el.getAttribute('aria-label') || '').trim()
      if (!label) continue
      if (res.some((r) => r.test(label))) {
        el.scrollIntoView({ block: 'center' })
        // Click inner <button> for d2l-button web components, OR el itself — never both (avoids double-firing!)
        const inner = el.shadowRoot?.querySelector('button')
        if (inner && !inner.disabled) inner.click()
        else el.click()
        return label
      }
    }
    return null
  })()`
  for (const { result } of await evalAllFrames<string | null>(wc, () => js)) {
    if (result) return result
  }
  return null
}

async function readQuizPage(wc: WebContents): Promise<{
  url: string
  questions: ScrapedQuestion[]
  hasNext: boolean
  hasSubmit: boolean
  fallbackText: string
}> {
  const buildScrapeJs = (frameIdx: number): string => `(() => {
    const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim()

    const isShown = (el) => {
      if (!el || el.hidden) return false
      if (el.tagName === 'INPUT' && (el.type || '').toLowerCase() === 'hidden') return false
      try {
        const st = getComputedStyle(el)
        if (st.display === 'none' || st.visibility === 'hidden') return false
      } catch {}
      return true
    }

    const walkAll = (root, sel) => {
      const out = []
      try { out.push(...root.querySelectorAll(sel)) } catch {}
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) out.push(...walkAll(el.shadowRoot, sel))
      }
      return out
    }

    // Deep text reader that pierces Brightspace Shadow DOM, <template>, and <d2l-html-block html="...">
    const deepText = (node, skipFn) => {
      if (!node) return ''
      if (node.nodeType === 3) return node.nodeValue || ''
      if (node.nodeType === 11) {
        let out = ''
        for (const ch of node.childNodes) out += deepText(ch, skipFn)
        return out
      }
      if (node.nodeType !== 1) return ''
      const tag = (node.tagName || '').toUpperCase()
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') return ''
      if (skipFn && skipFn(node)) return ''
      if (tag === 'D2L-HTML-BLOCK') {
        if (node.shadowRoot) {
          const st = deepText(node.shadowRoot, skipFn)
          if (clean(st)) return ' ' + st + ' '
        }
        const tpl = node.querySelector('template')
        if (tpl?.content) {
          const st = deepText(tpl.content, skipFn)
          if (clean(st)) return ' ' + st + ' '
        }
        const rawHtml = node.getAttribute('html')
        if (rawHtml) {
          try {
            const doc = new DOMParser().parseFromString(rawHtml, 'text/html')
            return ' ' + clean(doc.body?.textContent || '') + ' '
          } catch {}
        }
      }
      let out = ''
      if (node.shadowRoot) {
        for (const ch of node.shadowRoot.childNodes) out += deepText(ch, skipFn)
      }
      if (tag === 'SLOT' && typeof node.assignedNodes === 'function') {
        for (const ch of node.assignedNodes({ flatten: true })) out += deepText(ch, skipFn)
      } else {
        for (const ch of node.childNodes) out += deepText(ch, skipFn)
      }
      if (/^(P|DIV|BR|LI|TR|H[1-6]|LEGEND)$/.test(tag)) out += ' '
      return out
    }

    const TEXT_SEL = 'input[type="text"], input[type="number"], input:not([type]), textarea'

    const findRichBody = (root) => {
      const fromIframe = walkAll(root, 'iframe')
        .map((f) => { try { return f.contentDocument?.querySelector('[contenteditable="true"]') || null } catch { return null } })
        .find(Boolean)
      if (fromIframe) return fromIframe
      return walkAll(root, '[contenteditable="true"]').find(isShown) || null
    }

    const hasControls = (el) => {
      if (walkAll(el, 'input[type="radio"], input[type="checkbox"], select').some(isShown)) return true
      if (walkAll(el, TEXT_SEL).some(isShown)) return true
      return !!findRichBody(el)
    }

    // Prefer Brightspace's outer question wrapper (contains BOTH prompt + options).
    let containers = walkAll(document, '.d2l-quiz-question-autosave-container').filter(hasControls)
    if (!containers.length) {
      const generic = walkAll(document, '[class*="quiz-question"]').filter((el) => {
        const cls = String(el.className || '')
        return !/(header|number|points|saved|title)/i.test(cls) && hasControls(el)
      })
      containers = generic.filter((el) => !generic.some((other) => other !== el && el.contains(other)))
    }
    if (!containers.length) {
      const fields = walkAll(document, 'fieldset').filter(hasControls)
      containers = fields.map((fs) => {
        let cur = fs
        for (let step = 0; step < 3 && cur.parentElement; step++) {
          const parent = cur.parentElement
          if (parent.tagName === 'BODY' || parent.tagName === 'FORM') break
          if (walkAll(parent, 'fieldset').filter(hasControls).length > 1) break
          cur = parent
        }
        return cur
      })
      containers = [...new Set(containers)]
    }

    const getByIdDeep = (rootNode, id) => {
      if (!id) return null
      if (rootNode && typeof rootNode.getElementById === 'function') {
        const hit = rootNode.getElementById(id)
        if (hit) return hit
      }
      return document.getElementById(id)
    }

    const findLabel = (inp) => {
      const rootNode = inp.getRootNode?.() || document
      const labelledBy = (inp.getAttribute('aria-labelledby') || '').trim()
      if (labelledBy) {
        const parts = labelledBy
          .split(/\\s+/)
          .map((id) => clean(deepText(getByIdDeep(rootNode, id))))
          .filter(Boolean)
        if (parts.length) return parts.join(' ')
      }
      if (inp.id) {
        const esc = CSS.escape(inp.id)
        const localLbl = rootNode.querySelector?.('label[for="' + esc + '"]') || document.querySelector('label[for="' + esc + '"]')
        if (localLbl) {
          const t = clean(deepText(localLbl))
          if (t) return t
        }
      }
      for (const sel of ['label', 'tr', 'li', '.d2l-rowshadeonhover-selected-static', '.d2l-quiz-answer-container']) {
        const wrap = inp.closest(sel)
        if (wrap) {
          const skipSelf = (el) => el === inp || el.tagName === 'SELECT'
          const t = clean(deepText(wrap, skipSelf))
          if (t) return t
          if (walkAll(wrap, 'img, canvas, svg').some((e) => Math.max(e.naturalWidth || 0, e.getBoundingClientRect().width || 0) >= 40)) {
            return '[Image option - see attached screenshot]'
          }
        }
      }
      const sib = inp.parentElement?.nextElementSibling
      if (sib) {
        const t = clean(deepText(sib))
        if (t) return t
      }
      return clean(inp.getAttribute('aria-label') || inp.getAttribute('placeholder') || (inp.tagName === 'SELECT' ? '' : inp.value))
    }

    const questions = []
    containers.forEach((box, idx) => {
      const qid = 'f${frameIdx}_q' + (idx + 1)
      box.setAttribute('data-sh-q', qid)

      const radios = walkAll(box, 'input[type="radio"]').filter(isShown)
      const checks = walkAll(box, 'input[type="checkbox"]').filter(isShown)
      const selects = walkAll(box, 'select').filter(isShown)
      const texts = walkAll(box, TEXT_SEL).filter(isShown)
      const richBody = findRichBody(box)

      // Detect real diagrams/photos/charts (>= 80x60), ignoring tiny Brightspace UI icons
      const hasImage = walkAll(box, 'img, canvas, svg').some((el) => {
        const tag = (el.tagName || '').toUpperCase()
        if (tag === 'IMG') {
          const src = String(el.getAttribute('src') || '')
          if (/\\/d2l\\/img\\/|\\/icons?\\//i.test(src)) return false
        }
        const rect = el.getBoundingClientRect()
        const w = Math.max(el.naturalWidth || 0, rect.width || 0)
        const h = Math.max(el.naturalHeight || 0, rect.height || 0)
        return w >= 80 && h >= 60
      })

      const skipOptions = (el) => {
        const tag = (el.tagName || '').toUpperCase()
        if (tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'D2L-BUTTON') return true
        if ((tag === 'TR' || tag === 'LI') && el.querySelector('input[type="radio"], input[type="checkbox"]')) return true
        if (tag === 'LABEL' && (el.querySelector('input[type="radio"], input[type="checkbox"]') || el.getAttribute('for'))) return true
        const cls = typeof el.className === 'string' ? el.className : ''
        if (/d2l-quiz-answer-container|d2l-rowshadeonhover/i.test(cls)) return true
        return false
      }
      let prompt = clean(deepText(box, skipOptions)).slice(0, 2000)
      if (prompt.length < 12) {
        prompt = clean(deepText(box)).slice(0, 2000)
      }

      if (radios.length) {
        const options = radios.map((inp, j) => {
          const id = qid + '_o' + j
          inp.setAttribute('data-sh-id', id)
          return { id, label: findLabel(inp), checked: inp.checked }
        })
        questions.push({ qid, prompt, kind: 'radio', hasImage, options })
      } else if (checks.length) {
        const options = checks.map((inp, j) => {
          const id = qid + '_o' + j
          inp.setAttribute('data-sh-id', id)
          return { id, label: findLabel(inp), checked: inp.checked }
        })
        questions.push({ qid, prompt, kind: 'checkbox', hasImage, options })
      } else if (selects.length) {
        const mapped = selects.map((sel, j) => {
          const id = qid + '_s' + j
          sel.setAttribute('data-sh-id', id)
          const opts = [...sel.options].map((o) => ({ value: o.value, label: clean(o.text), selected: o.selected }))
          return { id, label: findLabel(sel).slice(0, 240), value: sel.value, options: opts }
        })
        questions.push({ qid, prompt, kind: 'select', hasImage, selects: mapped })
      } else if (richBody) {
        const id = qid + '_r0'
        richBody.setAttribute('data-sh-id', id)
        questions.push({ qid, prompt, kind: 'richtext', hasImage, value: clean(richBody.innerText) })
      } else if (texts.length) {
        const mapped = texts.map((inp, j) => {
          const id = qid + '_t' + j
          inp.setAttribute('data-sh-id', id)
          return { id, label: findLabel(inp).slice(0, 200), value: inp.value || '' }
        })
        questions.push({ qid, prompt, kind: 'text', hasImage, inputs: mapped, value: mapped[0]?.value ?? '' })
      }
    })

    const hasBtn = (re) =>
      walkAll(document, 'button, d2l-button, input[type="button"], input[type="submit"]')
        .some((el) => {
          if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false
          const r = el.getBoundingClientRect()
          if (r.width <= 0 || r.height <= 0) return false
          return re.test((el.innerText || el.textContent || el.value || el.getAttribute('text') || el.getAttribute('aria-label') || '').trim())
        })

    const bodyText = questions.length === 0 || questions.some((q) => q.prompt.length < 15)
      ? clean(deepText(document.body)).slice(0, 6000)
      : ''

    return {
      questions,
      hasNext: hasBtn(/^next\\s*page$/i),
      hasSubmit: hasBtn(/^(?:go\\s+to\\s+)?submit\\s*quiz$/i),
      bodyText
    }
  })()`

  const frames = await evalAllFrames<{ questions: ScrapedQuestion[]; hasNext: boolean; hasSubmit: boolean; bodyText: string }>(wc, buildScrapeJs)
  const questions = frames.flatMap((f) => f.result?.questions ?? [])
  const fallbackText = frames
    .map((f) => f.result?.bodyText ?? '')
    .filter((t) => t.length > 40)
    .join('\n---\n')
    .slice(0, 10_000)

  console.info(
    `[politeQuiz] url=${wc.getURL()} questions=${questions.length} diagrams=${questions.filter((q) => q.hasImage).length} sample="${(questions[0]?.prompt ?? '').slice(0, 90)}"`
  )

  return {
    url: wc.getURL(),
    questions,
    hasNext: frames.some((f) => f.result?.hasNext),
    hasSubmit: frames.some((f) => f.result?.hasSubmit),
    fallbackText
  }
}

function pageSignature(page: { url: string; questions: ScrapedQuestion[] }): string {
  const qs = page.questions.map((q) => `${q.kind}:${norm(q.prompt).slice(0, 120)}:${q.options?.length ?? q.selects?.length ?? q.inputs?.length ?? 0}`)
  return `${page.url}|${qs.join('||')}`
}

/** Auto-captures screenshots of questions that contain diagrams/images so Nova can see them straight away. */
async function captureDiagrams(
  wc: WebContents,
  questions: ScrapedQuestion[],
  win?: BrowserWindow | null
): Promise<{ images: QuizImage[]; capturedIds: Set<string> }> {
  const withImg = questions.filter((q) => q.hasImage).slice(0, 4)
  const images: QuizImage[] = []
  const capturedIds = new Set<string>()
  for (const q of withImg) {
    const shots = await captureQuestionShots(wc, q.qid, 'Diagram for', win)
    if (shots.length) {
      capturedIds.add(q.qid)
      images.push(...shots)
    }
  }
  return { images, capturedIds }
}

async function waitForQuestions(
  wc: WebContents,
  timeoutMs = 10_000,
  options?: { allowStartClick?: boolean; initialClickedUrl?: string | null; previousSig?: string }
): Promise<Awaited<ReturnType<typeof readQuizPage>>> {
  const deadline = Date.now() + timeoutMs
  let clickedStartUrl: string | null = options?.initialClickedUrl ?? null
  let last = await readQuizPage(wc)

  const ready = (p: typeof last): boolean => {
    if (!p.questions.length) return false
    if (options?.previousSig && pageSignature(p) === options.previousSig) return false
    return true
  }

  while (!ready(last) && Date.now() < deadline) {
    if (wc.isLoading()) {
      await sleep(500)
      last = await readQuizPage(wc)
      continue
    }
    if (options?.allowStartClick) {
      const curUrl = wc.getURL()
      if (clickedStartUrl !== curUrl) {
        const extraStart = await clickButton(wc, START_BUTTON_PATTERNS)
        if (extraStart) {
          clickedStartUrl = curUrl
          await sleep(1800)
          last = await readQuizPage(wc)
          continue
        }
      }
    }
    await sleep(700)
    last = await readQuizPage(wc)
  }
  return last
}

function findQuiz(courseQuery?: string, quizQuery?: string): { course: SchoolCourse; quiz: SchoolCourse['quizzes'][number] } | null {
  const d = schoolData()
  if (!d) return null
  const courses = courseQuery ? [findCourse(courseQuery)].filter((c): c is SchoolCourse => !!c) : d.courses
  const qn = norm(quizQuery ?? '')

  for (const c of courses) {
    if (!c.quizzes.length) continue
    if (!qn) {
      const next = c.quizzes.find((q) => !q.attempts) ?? c.quizzes[0]
      if (next) return { course: c, quiz: next }
    }
    const hit =
      c.quizzes.find((q) => norm(q.name) === qn) ??
      c.quizzes.find((q) => norm(q.name).includes(qn)) ??
      c.quizzes.find((q) => qn.split(' ').every((w) => norm(q.name).includes(w)))
    if (hit) return { course: c, quiz: hit }
  }
  return null
}

function formatPage(
  session: QuizSession,
  page: Awaited<ReturnType<typeof readQuizPage>>,
  capturedIds: Set<string>,
  heading?: string
): string {
  const lines = page.questions.map((q) => {
    const imgNote = q.hasImage
      ? capturedIds.has(q.qid)
        ? ' [DIAGRAM ATTACHED BELOW]'
        : ` [CONTAINS IMAGE/DIAGRAM - call see_studyhall(target: "quiz", session_id: "${session.id}", qid: "${q.qid}") to view it]`
      : ''

    if (q.kind === 'radio' || q.kind === 'checkbox') {
      const opts = (q.options ?? [])
        .map((o) => `  - [${o.id}] ${o.label}${o.checked ? ' (SELECTED)' : ''}`)
        .join('\n')
      return `${q.qid} (${q.kind})${imgNote}: ${q.prompt}\n${opts}`
    }

    if (q.kind === 'select') {
      const sels = (q.selects ?? []).map((s, idx) => {
        const sub = s.label ? ` — ${s.label}` : ''
        const opts = s.options
          .map((o) => `    - value=${JSON.stringify(o.value)} : ${o.label}${o.selected ? ' (SELECTED)' : ''}`)
          .join('\n')
        return `  Dropdown #${idx + 1} [target_id: ${s.id}]${sub}\n${opts}`
      })
      return `${q.qid} (select — pass target_id of each Dropdown and text = option value or label)${imgNote}: ${q.prompt}\n${sels.join('\n')}`
    }

    if (q.kind === 'text') {
      const ins = q.inputs ?? []
      if (ins.length <= 1) {
        const tid = ins[0]?.id ?? `${q.qid}_t0`
        const cur = ins[0]?.value ? ` [current: ${JSON.stringify(ins[0].value)}]` : ''
        return `${q.qid} (text, target_id: ${tid})${cur}${imgNote}: ${q.prompt}`
      }
      const blanks = ins
        .map((inp, idx) => {
          const sub = inp.label ? ` (${inp.label})` : ''
          const cur = inp.value ? ` [current: ${JSON.stringify(inp.value)}]` : ''
          return `  - Blank #${idx + 1} [target_id: ${inp.id}]${sub}${cur}`
        })
        .join('\n')
      return `${q.qid} (multi-blank text)${imgNote}: ${q.prompt}\n${blanks}`
    }

    const cur = q.value ? ` [current: ${JSON.stringify(q.value.slice(0, 120))}]` : ''
    return `${q.qid} (richtext, target_id: ${q.qid}_r0)${cur}${imgNote}: ${q.prompt}`
  })

  const parts = [
    `Quiz [${session.id}]: ${heading ?? session.title} (${page.questions.length} questions on this page)`,
    ...lines,
    `\nNavigation: ${
      page.hasNext
        ? `Has Next Page (pass session_id: "${session.id}", next_page: true in polite_quiz_answer)`
        : page.hasSubmit
          ? `Final page (call polite_quiz_submit with session_id: "${session.id}" after answering)`
          : 'Check page'
    }`
  ]
  if (page.fallbackText && page.questions.some((q) => q.prompt.length < 15)) {
    parts.push(`\nFull page text (fallback for any short prompts above):\n${page.fallbackText}`)
  }
  return parts.join('\n\n')
}

function questionStorageKey(prompt: string, opts: string[]): string {
  const p = norm(prompt)
  const o = opts.map((x) => norm(x)).filter(Boolean).join('|')
  return `${p}::${o}`
}

function questionOptionsList(q: ScrapedQuestion): string[] {
  if (q.kind === 'radio' || q.kind === 'checkbox') {
    return (q.options ?? []).map((o) => o.label).filter(Boolean)
  }
  if (q.kind === 'select') {
    const out: string[] = []
    for (const s of q.selects ?? []) {
      const labels = s.options.map((o) => o.label).filter((l) => l && !/^--|^select\b/i.test(l))
      if (s.label) out.push(`${s.label}: ${labels.join(' / ')}`)
      else out.push(...labels)
    }
    return out
  }
  return []
}

function recordPageQuestions(session: QuizSession, questions: ScrapedQuestion[], images: QuizImage[]): void {
  session.lastScraped = questions
  const record = session.record
  const now = new Date().toISOString()

  for (const q of questions) {
    const opts = questionOptionsList(q)
    const key = questionStorageKey(q.prompt, opts)
    if (!norm(q.prompt)) continue

    // Exact qid match (prevents f0_q1 stealing diagrams from f0_q10)
    const qImgs = images
      .filter((img) => img.qid === q.qid)
      .slice(0, 2)
      .map((img) => `data:image/jpeg;base64,${img.data}`)

    const existing = record.questions.find(
      (item) => questionStorageKey(item.prompt, item.options) === key
    )
    if (existing) {
      if (!existing.options.length && opts.length) existing.options = opts
      if (!existing.images.length && qImgs.length) existing.images = qImgs
    } else {
      record.questions.push({
        id: `item_${record.questions.length + 1}_${Math.random().toString(36).slice(2, 6)}`,
        prompt: q.prompt,
        kind: q.kind,
        options: opts,
        chosen: [],
        images: qImgs,
        note: '',
        ease: 2.5,
        repetitions: 0,
        interval_days: 0,
        due_at: now
      })
    }
  }
  void upsertSavedQuiz(record).catch(() => {})
}

function recordAppliedAnswers(
  session: QuizSession,
  appliedAnswers: { target_id: string; text?: string; resolvedLabel?: string }[]
): void {
  if (!session.lastScraped.length || !appliedAnswers.length) return
  const record = session.record

  for (const a of appliedAnswers) {
    for (const q of session.lastScraped) {
      let val: string | null = null
      let multi = false

      if (q.kind === 'radio' || q.kind === 'checkbox') {
        const opt = q.options?.find((o) => o.id === a.target_id)
        if (opt) {
          val = opt.label || a.target_id
          multi = q.kind === 'checkbox'
        }
      } else if (q.kind === 'select') {
        const sel = q.selects?.find((s) => s.id === a.target_id)
        if (sel) {
          const picked = a.resolvedLabel || sel.options.find((o) => o.value === (a.text ?? ''))?.label || a.text || ''
          val = sel.label && (q.selects?.length ?? 0) > 1 ? `${sel.label} -> ${picked}` : picked
          multi = (q.selects?.length ?? 0) > 1
        }
      } else if (q.kind === 'text') {
        const inp = q.inputs?.find((i) => i.id === a.target_id)
        if (inp || a.target_id === `${q.qid}_t0`) {
          const raw = a.text ?? ''
          val = inp?.label && (q.inputs?.length ?? 0) > 1 ? `${inp.label}: ${raw}` : raw
          multi = (q.inputs?.length ?? 0) > 1
        }
      } else if (q.kind === 'richtext' && a.target_id === `${q.qid}_r0`) {
        val = a.text ?? ''
      }

      if (val === null) continue
      const opts = questionOptionsList(q)
      const key = questionStorageKey(q.prompt, opts)
      const saved = record.questions.find(
        (item) => questionStorageKey(item.prompt, item.options) === key
      )
      if (!saved) continue

      if (multi) {
        if (a.text === 'false' || a.text === 'uncheck') {
          saved.chosen = saved.chosen.filter((x) => x !== val)
        } else if (val && !saved.chosen.includes(val)) {
          saved.chosen.push(val)
        }
      } else {
        saved.chosen = val ? [val] : []
      }
      break
    }
  }
  void upsertSavedQuiz(record).catch(() => {})
}

export async function openPoliteQuiz(courseQuery?: string, quizQuery?: string): Promise<QuizResult> {
  pruneDeadSessions()
  let session: QuizSession | null = null
  let isNewWindow = false

  if (!courseQuery && !quizQuery) {
    // Check visible PoliteMall tab first if user explicitly opened a quiz there
    const pv = politeView()
    if (pv && !pv.webContents.isDestroyed() && politeViewVisible() && isQuizSummaryOrAttemptUrl(pv.webContents.getURL())) {
      const existingView = [...sessions.values()].find((s) => s.source === 'view' && !s.wc.isDestroyed())
      const dt = await pv.webContents.mainFrame.executeJavaScript('document.title', true).catch(() => '')
      const title =
        typeof dt === 'string' && dt.trim()
          ? dt.replace(/\s*-\s*PoliteMall.*$/i, '').trim()
          : 'Current Quiz'
      const url = pv.webContents.getURL()
      const qKey = attemptKeyFromUrl(url)

      if (existingView && existingView.quizKey === qKey && !existingView.submitted) {
        session = existingView
        session.lastTouched = Date.now()
      } else {
        const id = `qz_${nextSessionNum++}`
        session = {
          id,
          source: 'view',
          win: null,
          wc: pv.webContents,
          courseName: 'PoliteMall',
          title,
          quizKey: qKey,
          record: {
            id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            title,
            course: 'PoliteMall',
            url,
            startedAt: new Date().toISOString(),
            questions: []
          },
          lastScraped: [],
          submitted: false,
          lastTouched: Date.now()
        }
        sessions.set(id, session)
      }
    } else {
      const active = activeUnsubmittedSessions()
      if (active.length) {
        session = active[0]
        session.lastTouched = Date.now()
      }
    }
  }

  if (!session) {
    const hit = findQuiz(courseQuery, quizQuery)
    if (!hit) {
      return {
        text: `Couldn't find a matching quiz${quizQuery ? ` for "${quizQuery}"` : ''}. Call school first to check the exact course and quiz name.`
      }
    }
    const courseName = hit.course.code || hit.course.name || 'PoliteMall'
    const title = `${hit.quiz.name} (${courseName})`
    const quizKey = `course:${hit.course.id}:quiz:${hit.quiz.id}`

    // Reuse existing open session for the same quiz if still active
    const existingSame = [...sessions.values()].find(
      (s) => s.quizKey === quizKey && !s.submitted && !s.wc.isDestroyed()
    )
    if (existingSame) {
      session = existingSame
      session.lastTouched = Date.now()
      if (session.win && !session.win.isDestroyed()) {
        if (session.win.isMinimized()) session.win.restore()
        session.win.showInactive()
      }
    } else {
      // Enforce concurrency cap on unsubmitted windows; close old submitted windows if needed
      const activeWins = activeUnsubmittedSessions().filter((s) => s.source === 'win')
      if (activeWins.length >= MAX_CONCURRENT_QUIZZES) {
        const list = activeWins.map((s) => `[${s.id}] ${s.title}`).join(', ')
        return {
          text: `Already running the maximum of ${MAX_CONCURRENT_QUIZZES} concurrent quizzes (${list}). Finish and submit one before opening another.`
        }
      }
      // Reap already-submitted windows if too many total windows are lingering
      for (const s of sessions.values()) {
        if (s.submitted && s.win && !s.win.isDestroyed() && sessions.size >= MAX_CONCURRENT_QUIZZES) {
          s.win.close()
          sessions.delete(s.id)
        }
      }

      const id = `qz_${nextSessionNum++}`
      const slotIdx = activeWins.length
      const w = createQuizWin(slotIdx, title)
      const url = `${LMS}/d2l/lms/quizzing/user/quiz_summary.d2l?qi=${hit.quiz.id}&ou=${hit.course.id}`

      // Register BEFORE awaiting loadURL so parallel openPoliteQuiz calls don't collide on slots/keys
      session = {
        id,
        source: 'win',
        win: w,
        wc: w.webContents,
        courseName,
        title,
        quizKey,
        record: {
          id: `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          title,
          course: courseName,
          url,
          startedAt: new Date().toISOString(),
          questions: []
        },
        lastScraped: [],
        submitted: false,
        lastTouched: Date.now()
      }
      sessions.set(id, session)
      w.on('closed', () => {
        sessions.delete(id)
        if (lastSessionId === id) lastSessionId = null
      })
      isNewWindow = true

      w.showInactive()
      if (activeWins.length === 0) w.focus()
      await w.loadURL(url).catch((e) => {
        if (!String(e).includes('ERR_ABORTED')) throw e
      })
      await sleep(1600)
    }
  }

  lastSessionId = session.id
  const wc = session.wc

  if (wc.isDestroyed()) {
    sessions.delete(session.id)
    return { text: `The quiz window for "${session.title}" was closed before it finished loading.` }
  }

  if (!wc.getURL().startsWith(LMS)) {
    return {
      text: 'PoliteMall redirected away from the LMS (your Microsoft sign-in probably expired). Sign in again in Settings → PoliteMall first.'
    }
  }

  const preStartUrl = wc.getURL()
  const started = await clickButton(wc, START_BUTTON_PATTERNS)
  if (started) await sleep(1800)

  const page = await waitForQuestions(wc, 10_000, {
    allowStartClick: true,
    initialClickedUrl: started ? preStartUrl : null
  })
  if (!page.questions.length) {
    const shot = await captureWcJpeg(wc, session.win)
    if (isNewWindow) {
      // Keep the window open in case the user wants to enter a password / click Start manually
      session.lastTouched = Date.now()
    }
    return {
      text: `Opened "${session.title}" [${session.id}] at ${page.url}, but no questions were detected (it may need a password, LockDown Browser, or clicking Start manually).${page.fallbackText ? `\n\nVisible page text:\n${page.fallbackText.slice(0, 2000)}` : ''}`,
      images: shot ? [{ label: `Current view of ${session.title}`, data: shot }] : undefined
    }
  }

  session.record.url = page.url
  const { images, capturedIds } = await captureDiagrams(wc, page.questions, session.win)
  recordPageQuestions(session, page.questions, images)
  return { text: formatPage(session, page, capturedIds), images }
}

type ApplyOutcome = {
  ok: boolean
  reason?: string
  resolvedLabel?: string
}

export async function answerPoliteQuiz(
  answers: { target_id: string; text?: string }[],
  nextPage = false,
  sessionId?: string
): Promise<QuizResult> {
  const session = resolveSession(sessionId)
  if (!session) {
    return {
      text: sessionId
        ? `No open PoliteMall quiz session with session_id "${sessionId}". Call polite_quiz_list or polite_quiz_open.`
        : 'No PoliteMall quiz is open. Call polite_quiz_open first.'
    }
  }
  const wc = session.wc
  session.lastTouched = Date.now()
  lastSessionId = session.id

  const applied: { target_id: string; text?: string; resolvedLabel?: string }[] = []
  const failed: { target_id: string; reason: string }[] = []

  for (const a of answers) {
    const js = `(() => {
      const findTarget = (root) => {
        const direct = root.querySelector('[data-sh-id="' + ${JSON.stringify(a.target_id)} + '"]')
        if (direct) return direct
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot) {
            const hit = findTarget(el.shadowRoot)
            if (hit) return hit
          }
        }
        return null
      }
      const el = findTarget(document)
      if (!el) return { ok: false, reason: 'not_found' }
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') {
        return { ok: false, reason: 'disabled' }
      }
      el.scrollIntoView({ block: 'center' })

      if (el.isContentEditable) {
        const txt = ${JSON.stringify(a.text ?? '')}
        let syncedTiny = false
        try {
          const tiny = window.parent?.tinymce || window.tinymce
          if (tiny && Array.isArray(tiny.editors)) {
            const ed = tiny.editors.find((e) => e && typeof e.getBody === 'function' && e.getBody() === el)
            if (ed) {
              const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
              const html = txt.split(/\\n+/).map((p) => '<p>' + esc(p) + '</p>').join('')
              ed.setContent(html)
              ed.fire('input')
              ed.fire('change')
              if (typeof ed.save === 'function') ed.save()
              syncedTiny = true
            }
          }
        } catch {}
        if (!syncedTiny) {
          el.focus()
          el.innerText = txt
          el.dispatchEvent(new Event('input', { bubbles: true }))
          el.dispatchEvent(new Event('keyup', { bubbles: true }))
          el.dispatchEvent(new Event('change', { bubbles: true }))
          el.blur()
        }
        return { ok: true }
      }

      if (el.tagName === 'SELECT') {
        const raw = String(${JSON.stringify(a.text ?? '')}).trim()
        const normTxt = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
        const opts = [...el.options]
        let match = opts.find((o) => o.value === raw)
        if (!match && raw) match = opts.find((o) => o.text.trim().toLowerCase() === raw.toLowerCase())
        if (!match && raw) {
          const nr = normTxt(raw)
          match = opts.find((o) => normTxt(o.text) === nr) || opts.find((o) => nr && normTxt(o.text).includes(nr))
        }
        if (!match) return { ok: false, reason: 'option_not_found' }
        el.value = match.value
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return el.value === match.value
          ? { ok: true, resolvedLabel: match.text.trim() }
          : { ok: false, reason: 'value_not_applied' }
      }

      if (el.type === 'radio' || el.type === 'checkbox') {
        const wantChecked = el.type === 'radio' ? true : !/^(false|uncheck|off)$/i.test(String(${JSON.stringify(a.text ?? '')}).trim())
        if (el.checked !== wantChecked) {
          el.click()
        }
        if (el.checked !== wantChecked && el.id) {
          const rootNode = el.getRootNode?.() || document
          const esc = CSS.escape(el.id)
          const l = rootNode.querySelector?.('label[for="' + esc + '"]') || document.querySelector('label[for="' + esc + '"]')
          if (l) l.click()
        }
        if (el.checked !== wantChecked) {
          el.checked = wantChecked
          el.dispatchEvent(new Event('input', { bubbles: true }))
          el.dispatchEvent(new Event('change', { bubbles: true }))
        }
        return el.checked === wantChecked
          ? { ok: true }
          : { ok: false, reason: 'toggle_failed' }
      }

      el.focus()
      const txt = ${JSON.stringify(a.text ?? '')}
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      if (setter) setter.call(el, txt)
      else el.value = txt
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      el.blur()
      return { ok: true }
    })()`

    const hits = await evalAllFrames<ApplyOutcome>(wc, () => js)
    const matched = hits.find((h) => h.result && h.result.reason !== 'not_found')?.result
    if (matched?.ok) {
      applied.push({ target_id: a.target_id, text: a.text, resolvedLabel: matched.resolvedLabel })
    } else {
      failed.push({ target_id: a.target_id, reason: matched?.reason ?? 'not_found' })
    }
    await sleep(450 + Math.floor(Math.random() * 450))
  }

  recordAppliedAnswers(session, applied)
  // Give Brightspace autosave a moment to flush
  await sleep(900)

  const failSummary = failed.length
    ? ` Failed (${failed.length}): ${failed.map((f) => `${f.target_id} (${f.reason})`).join(', ')}.`
    : ''

  if (nextPage) {
    const before = await readQuizPage(wc)
    const prevSig = pageSignature(before)
    const clicked = await clickButton(wc, ['^next\\s*page$'])
    if (!clicked) {
      return {
        text: `Quiz [${session.id}]: Saved ${applied.length}/${answers.length} answers.${failSummary} Could not find a "Next Page" button on this page. ${before.hasSubmit ? 'This looks like the final page — call polite_quiz_submit.' : ''}`
      }
    }

    // Handle optional Brightspace confirmation popup ("cannot go back" / "unanswered questions")
    const deadline = Date.now() + 10_000
    let confirmedDialog = false
    let next = await readQuizPage(wc)
    while (Date.now() < deadline) {
      if (next.questions.length > 0 && pageSignature(next) !== prevSig) break
      if (!confirmedDialog && !wc.isLoading()) {
        const dlg = await clickButton(wc, ['^yes$', '^continue$', '^ok$', '^next\\s*page$'], true)
        if (dlg) {
          confirmedDialog = true
          await sleep(1200)
        }
      }
      await sleep(700)
      next = await readQuizPage(wc)
    }

    if (pageSignature(next) === prevSig) {
      const shot = await captureWcJpeg(wc, session.win)
      return {
        text: `Quiz [${session.id}]: Saved ${applied.length}/${answers.length} answers.${failSummary} Clicked "${clicked}", but the page did not advance (there may be a blocking modal or validation message).`,
        images: shot ? [{ label: `Stuck page for ${session.id}`, data: shot }] : undefined
      }
    }

    const { images, capturedIds } = await captureDiagrams(wc, next.questions, session.win)
    recordPageQuestions(session, next.questions, images)
    return {
      text: `Quiz [${session.id}]: Saved ${applied.length}/${answers.length} answers${failSummary} and moved to the next page.\n\n${formatPage(session, next, capturedIds, `${session.title} — Next Page`)}`,
      images
    }
  }

  const state = await readQuizPage(wc)
  return {
    text: `Quiz [${session.id}]: Saved ${applied.length}/${answers.length} answers on this page.${failSummary} ${
      state.hasNext
        ? `There is a Next Page (pass session_id: "${session.id}", next_page: true).`
        : state.hasSubmit
          ? `Ready to submit with polite_quiz_submit(session_id: "${session.id}").`
          : ''
    }`
  }
}

export async function submitPoliteQuiz(sessionId?: string): Promise<{ ok: boolean; text: string }> {
  const session = resolveSession(sessionId)
  if (!session) {
    return {
      ok: false,
      text: sessionId
        ? `No open PoliteMall quiz session with session_id "${sessionId}".`
        : 'No PoliteMall quiz is open.'
    }
  }
  const wc = session.wc
  session.lastTouched = Date.now()
  const beforeUrl = wc.getURL()
  const beforeQuestions = (await readQuizPage(wc)).questions.length

  const first = await clickButton(wc, ['^(?:go\\s+to\\s+)?submit\\s*quiz$'])
  if (!first) return { ok: false, text: `Quiz [${session.id}]: Could not find the "Submit Quiz" button on the current page.` }

  // Wait up to 10s for Brightspace's confirmation page or dialog to appear, then confirm
  let confirm: string | null = null
  const confirmDeadline = Date.now() + 10_000
  await sleep(1400)
  while (Date.now() < confirmDeadline && !confirm) {
    if (wc.isLoading()) {
      await sleep(500)
      continue
    }
    const curUrl = wc.getURL()
    if (isSubmissionResultUrl(curUrl) && curUrl !== beforeUrl) {
      confirm = 'already submitted'
      break
    }
    // Prefer dialog confirm button first; if URL changed or question inputs disappeared (confirmation screen), match page button too
    confirm = await clickButton(wc, ['^yes,?\\s*submit', '^submit\\s*quiz$', '^yes$'], true)
    if (!confirm) {
      const onConfirmScreen =
        curUrl !== beforeUrl || (beforeQuestions > 0 && (await readQuizPage(wc)).questions.length === 0)
      if (onConfirmScreen) {
        confirm = await clickButton(wc, ['^submit\\s*quiz$', '^yes,?\\s*submit'])
      }
    }
    if (!confirm) await sleep(700)
  }

  // Wait for final submission summary page to load
  const doneDeadline = Date.now() + 8_000
  await sleep(1500)
  while (Date.now() < doneDeadline) {
    if (!wc.isLoading() && (isSubmissionResultUrl(wc.getURL()) || wc.getURL() !== beforeUrl)) break
    await sleep(600)
  }

  const summary = await evalAllFrames<string>(
    wc,
    () => `(() => (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 800))()`
  )
  const pageText = summary.map((s) => s.result).filter(Boolean).join('\n').slice(0, 800)
  const submitted = !!confirm || isSubmissionResultUrl(wc.getURL()) || /attempt\s+score|your\s+quiz\s+has\s+been\s+submitted|submission\s+view/i.test(pageText)

  if (submitted) {
    session.submitted = true
    session.record.submittedAt = new Date().toISOString()
    const m = /(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*%)/.exec(pageText)
    if (m) session.record.score = m[1].replace(/\s+/g, ' ').trim()
    await upsertSavedQuiz(session.record).catch(() => {})
    if (lastSessionId === session.id) {
      lastSessionId = activeUnsubmittedSessions()[0]?.id ?? null
    }
  }

  return submitted
    ? { ok: true, text: `Quiz [${session.id}] "${session.title}" submitted (confirmed "${confirm ?? 'page'}"). Page says:\n${pageText}` }
    : { ok: false, text: `Quiz [${session.id}]: Clicked "${first}", but did not see confirmation complete. Page says:\n${pageText}` }
}

/** Captures a live screenshot from inside Studyhall itself (bypasses the screen-helper blindspot). */
export async function seeStudyhall(
  target: 'auto' | 'quiz' | 'politemall' | 'app' = 'auto',
  qid?: string,
  sessionId?: string
): Promise<QuizResult> {
  const pv = politeView()
  const mainWin = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.getTitle() === 'Studyhall')
  const session = resolveSession(sessionId)
  const qWc = session?.wc ?? null

  if (qid && qWc) {
    const images = await captureQuestionShots(qWc, qid, `Quiz ${session?.id ?? ''}`.trim(), session?.win)
    return images.length
      ? { text: `Captured Studyhall quiz [${session?.id}] scrolled to ${qid} (${images.length} view${images.length > 1 ? 's' : ''}).`, images }
      : { text: `Could not capture the quiz window for ${qid}.` }
  }

  let wc: WebContents | null = null
  let win: BrowserWindow | null = null
  let label = 'Studyhall'

  if (target === 'quiz' || sessionId) {
    wc = qWc
    win = session?.win ?? null
    label = session ? `PoliteMall Quiz [${session.id}]` : 'PoliteMall Quiz'
  } else if (target === 'politemall') {
    wc = qWc ?? (pv && !pv.webContents.isDestroyed() ? pv.webContents : null)
    win = session?.win ?? null
    label = 'PoliteMall in Studyhall'
  } else if (target === 'app') {
    wc = mainWin?.webContents ?? null
    win = mainWin ?? null
    label = 'Studyhall main window'
  } else {
    if (session && session.source === 'win' && session.win && !session.win.isDestroyed() && session.win.isVisible()) {
      wc = session.wc
      win = session.win
      label = `PoliteMall Quiz [${session.id}]`
    } else if (politeViewVisible() && pv && !pv.webContents.isDestroyed()) {
      wc = pv.webContents
      label = 'PoliteMall in Studyhall'
    } else if (mainWin) {
      wc = mainWin.webContents
      win = mainWin
      label = 'Studyhall main window'
    }
  }

  if (!wc) return { text: `No matching Studyhall window (${target}) is open right now.` }
  if (wc === qWc) {
    const firstQ = await evalAllFrames<string | null>(
      wc,
      () => `(() => {
        const findFirst = (root) => {
          const hit = root.querySelector('[data-sh-q]')
          if (hit) return hit.getAttribute('data-sh-q')
          for (const el of root.querySelectorAll('*')) {
            if (el.shadowRoot) {
              const inner = findFirst(el.shadowRoot)
              if (inner) return inner
            }
          }
          return null
        }
        return findFirst(document)
      })()`
    )
    const foundQid = firstQ.find((f) => f.result)?.result
    if (foundQid) {
      const images = await captureQuestionShots(wc, foundQid, label, win)
      if (images.length) {
        return { text: `Captured ${label} (${images.length} view${images.length > 1 ? 's' : ''}).`, images }
      }
    }
  }
  const data = await captureWcJpeg(wc, win)
  if (!data) return { text: `Could not capture ${label} (it may be minimized or hidden).` }
  return { text: `Captured ${label} (${wc.getURL()}).`, images: [{ label, data }] }
}

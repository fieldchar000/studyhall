import { app, BrowserWindow, dialog, shell } from 'electron'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { SavedQuiz, SavedQuizQuestion } from '@shared/types'

const DIR = (): string => join(app.getPath('userData'), 'nova', 'quizzes')
const safeId = (id: string): string => id.replace(/[^a-zA-Z0-9_-]/g, '')
const fileOf = (id: string): string => join(DIR(), `${safeId(id)}.json`)

function notifyChanged(): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('quizzes:changed')
  }
}

export async function listSavedQuizzes(): Promise<SavedQuiz[]> {
  try {
    const dir = DIR()
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json'))
    const out: SavedQuiz[] = []
    for (const f of files) {
      try {
        const parsed = JSON.parse(await readFile(join(dir, f), 'utf8')) as SavedQuiz
        if (parsed && parsed.id && Array.isArray(parsed.questions)) out.push(parsed)
      } catch { /* ignore corrupt entry */ }
    }
    return out.sort((a, b) =>
      (b.submittedAt ?? b.startedAt).localeCompare(a.submittedAt ?? a.startedAt)
    )
  } catch {
    return []
  }
}

export async function getSavedQuiz(id: string): Promise<SavedQuiz | null> {
  const clean = safeId(id)
  if (!clean) return null
  try {
    return JSON.parse(await readFile(fileOf(clean), 'utf8')) as SavedQuiz
  } catch {
    return null
  }
}

export async function upsertSavedQuiz(quiz: SavedQuiz): Promise<SavedQuiz> {
  await mkdir(DIR(), { recursive: true })
  await writeFile(fileOf(quiz.id), JSON.stringify(quiz, null, 2), 'utf8')
  notifyChanged()
  return quiz
}

export async function deleteSavedQuiz(id: string): Promise<boolean> {
  const clean = safeId(id)
  if (!clean) return false
  await rm(fileOf(clean), { force: true }).catch(() => {})
  notifyChanged()
  return true
}

export async function reviewQuizQuestion(
  quizId: string,
  questionId: string,
  grade: 1 | 3 | 4 | 5
): Promise<SavedQuiz | null> {
  const quiz = await getSavedQuiz(quizId)
  if (!quiz) return null
  const q = quiz.questions.find((item) => item.id === questionId)
  if (!q) return null

  const now = new Date()
  let ease = Number.isFinite(q.ease) ? q.ease : 2.5
  let repetitions = Number.isFinite(q.repetitions) ? q.repetitions : 0
  let interval_days = Number.isFinite(q.interval_days) ? q.interval_days : 0

  if (grade < 3) {
    repetitions = 0
    interval_days = 0
  } else {
    interval_days =
      repetitions === 0 ? 1 : repetitions === 1 ? 6 : Math.round(interval_days * ease)
    repetitions += 1
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)))

  const due = new Date(now)
  if (grade < 3) due.setMinutes(due.getMinutes() + 10)
  else due.setDate(due.getDate() + interval_days)

  q.ease = Math.round(ease * 100) / 100
  q.repetitions = repetitions
  q.interval_days = interval_days
  q.due_at = due.toISOString()
  q.last_reviewed_at = now.toISOString()
  return upsertSavedQuiz(quiz)
}

export async function updateQuizQuestionNote(
  quizId: string,
  questionId: string,
  note: string
): Promise<SavedQuiz | null> {
  const quiz = await getSavedQuiz(quizId)
  if (!quiz) return null
  const q = quiz.questions.find((item) => item.id === questionId)
  if (!q) return null
  q.note = String(note ?? '').trim()
  return upsertSavedQuiz(quiz)
}

export async function createManualQuiz(input: {
  title: string
  course: string
  questions: { prompt: string; options?: string[]; chosen?: string[]; note?: string }[]
}): Promise<SavedQuiz> {
  const now = new Date().toISOString()
  const id = `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const questions: SavedQuizQuestion[] = (input.questions ?? [])
    .filter((q) => q.prompt?.trim())
    .map((q, idx) => ({
      id: `item_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
      prompt: q.prompt.trim(),
      kind: q.options && q.options.length ? 'radio' : 'text',
      options: (q.options ?? []).map((o) => o.trim()).filter(Boolean),
      chosen: (q.chosen ?? []).map((c) => c.trim()).filter(Boolean),
      images: [],
      note: (q.note ?? '').trim(),
      ease: 2.5,
      repetitions: 0,
      interval_days: 0,
      due_at: now
    }))
  return upsertSavedQuiz({
    id,
    title: input.title.trim() || 'Practice Quiz',
    course: input.course.trim() || 'General',
    url: '',
    startedAt: now,
    submittedAt: now,
    questions
  })
}

const exportedPdfPaths = new Set<string>()

const escHtml = (s: string): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const safeFileName = (s: string): string =>
  String(s || 'Studyhall-Quiz')
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100) || 'Studyhall-Quiz'

const fmtPdfDate = (iso?: string): string => {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

const isSafeDataImg = (src: string): boolean =>
  /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(src)

function renderQuizPdfHtml(quizzes: SavedQuiz[], includeAnswers: boolean, docTitle: string): string {
  const answerKeySections: string[] = []

  const quizBlocks = quizzes
    .map((qz, qzIdx) => {
      const dateStr = fmtPdfDate(qz.submittedAt ?? qz.startedAt)
      const meta = [
        `${qz.questions.length} question${qz.questions.length === 1 ? '' : 's'}`,
        dateStr ? (qz.submittedAt ? `Submitted ${dateStr}` : `Started ${dateStr}`) : '',
        includeAnswers && qz.score ? `Score: ${qz.score}` : ''
      ]
        .filter(Boolean)
        .join(' · ')

      const keyItems: string[] = []

      const qHtml = qz.questions
        .map((q, idx) => {
          const validImgs = (q.images ?? []).filter((src) => typeof src === 'string' && isSafeDataImg(src))
          const imgsHtml = validImgs.length
            ? `<div class="imgs">${validImgs
                .map((src, i) => `<img src="${src}" alt="Q${idx + 1} image ${i + 1}" />`)
                .join('')}</div>`
            : ''

          const chosen = (q.chosen ?? []).filter(Boolean)
          const matchesOpt = (opt: string): boolean =>
            chosen.some((c) => c.toLowerCase().trim() === opt.toLowerCase().trim())
          const anyOptMatched = (q.options ?? []).some(matchesOpt)

          const optsHtml =
            q.options && q.options.length > 0
              ? `<ul class="opts">${q.options
                  .map((opt, j) => {
                    const picked = includeAnswers && matchesOpt(opt)
                    const letter = String.fromCharCode(65 + j)
                    return `<li class="opt${picked ? ' picked' : ''}"><span class="opt-key">${picked ? '✓' : `${letter}.`}</span><span>${escHtml(opt)}</span></li>`
                  })
                  .join('')}</ul>`
              : !includeAnswers
                ? `<div class="write-lines"><div></div><div></div></div>`
                : ''

          const extraAnswerHtml =
            includeAnswers && chosen.length > 0 && (!q.options.length || !anyOptMatched)
              ? `<div class="ans-box"><strong>Answer:</strong> ${escHtml(chosen.join(' · '))}</div>`
              : ''

          const noteHtml =
            includeAnswers && q.note
              ? `<div class="note-box"><strong>Note:</strong> ${escHtml(q.note)}</div>`
              : ''

          if (!includeAnswers && (chosen.length > 0 || q.note)) {
            const ansText = chosen.length ? escHtml(chosen.join(' · ')) : '<em>No answer recorded</em>'
            const notePart = q.note ? `<div class="key-note">${escHtml(q.note)}</div>` : ''
            keyItems.push(`<li><strong>Q${idx + 1}.</strong> ${ansText}${notePart}</li>`)
          }

          return `<article class="q-card">
  <div class="q-head"><span class="q-num">Q${idx + 1}.</span><div class="q-prompt">${escHtml(q.prompt)}</div></div>
  ${imgsHtml}
  ${optsHtml}
  ${extraAnswerHtml}
  ${noteHtml}
</article>`
        })
        .join('\n')

      if (!includeAnswers && keyItems.length > 0) {
        answerKeySections.push(
          `<section class="key-group"><h3>${escHtml(qz.course ? `${qz.course} — ${qz.title}` : qz.title)}</h3><ol class="key-list">${keyItems.join('')}</ol></section>`
        )
      }

      return `<section class="quiz-section${qzIdx > 0 ? ' page-break' : ''}">
  <header class="quiz-header">
    ${qz.course ? `<div class="course">${escHtml(qz.course)}</div>` : ''}
    <h1>${escHtml(qz.title)}</h1>
    <div class="meta">${escHtml(meta)}${includeAnswers ? '' : ' · Practice Worksheet'}</div>
  </header>
  ${qHtml}
</section>`
    })
    .join('\n')

  const keyHtml =
    !includeAnswers && answerKeySections.length > 0
      ? `<section class="page-break answer-key">
  <header class="quiz-header">
    <div class="course">Answer Key</div>
    <h1>${escHtml(docTitle)}</h1>
  </header>
  ${answerKeySections.join('\n')}
</section>`
      : ''

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escHtml(docTitle)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
    color: #16181d;
    background: #ffffff;
    font-size: 11.5pt;
    line-height: 1.48;
  }
  .page-break { page-break-before: always; break-before: page; }
  .quiz-header {
    border-bottom: 2px solid #1e293b;
    padding-bottom: 10px;
    margin-bottom: 16px;
  }
  .course {
    font-size: 9pt;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #475569;
  }
  .quiz-header h1 {
    margin: 3px 0 4px;
    font-size: 17pt;
    line-height: 1.25;
    color: #0f172a;
  }
  .meta {
    font-size: 9.5pt;
    color: #64748b;
  }
  .q-card {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
    margin-bottom: 12px;
    break-inside: avoid;
    page-break-inside: avoid;
    background: #ffffff;
  }
  .q-head {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }
  .q-num {
    font-weight: 700;
    color: #334155;
    white-space: nowrap;
  }
  .q-prompt {
    font-weight: 600;
    color: #0f172a;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .imgs {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 10px;
  }
  .imgs img {
    display: block;
    max-width: 100%;
    max-height: 410px;
    width: auto;
    height: auto;
    object-fit: contain;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .opts {
    list-style: none;
    padding: 0;
    margin: 10px 0 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .opt {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 6px 9px;
    border-radius: 7px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    font-size: 10.5pt;
  }
  .opt.picked {
    border-color: #16a34a;
    background: #ecfdf5;
    color: #14532d;
    font-weight: 600;
  }
  .opt-key {
    font-weight: 700;
    min-width: 18px;
    color: #475569;
  }
  .opt.picked .opt-key { color: #15803d; }
  .ans-box {
    margin-top: 9px;
    padding: 7px 10px;
    border-radius: 7px;
    border: 1px solid #86efac;
    background: #ecfdf5;
    color: #14532d;
    font-size: 10.5pt;
    white-space: pre-wrap;
  }
  .note-box {
    margin-top: 8px;
    padding: 7px 10px;
    border-radius: 7px;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    color: #334155;
    font-size: 10pt;
    white-space: pre-wrap;
  }
  .write-lines {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .write-lines div {
    border-bottom: 1px dashed #94a3b8;
    height: 14px;
  }
  .key-group h3 {
    margin: 12px 0 6px;
    font-size: 12pt;
    color: #0f172a;
  }
  .key-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-size: 10.5pt;
  }
  .key-note {
    margin-top: 2px;
    font-size: 9.5pt;
    color: #475569;
  }
</style>
</head>
<body>
${quizBlocks}
${keyHtml}
</body>
</html>`
}

export async function exportQuizzesPdf(options: {
  quizIds: string[]
  includeAnswers?: boolean
  title?: string
}): Promise<{ ok: boolean; path?: string; cancelled?: boolean; error?: string }> {
  const ids = Array.isArray(options?.quizIds) ? options.quizIds.map((x) => safeId(String(x ?? ''))).filter(Boolean) : []
  if (!ids.length) return { ok: false, error: 'No quizzes selected to export.' }

  const loaded: SavedQuiz[] = []
  for (const id of ids) {
    const qz = await getSavedQuiz(id)
    if (qz) loaded.push(qz)
  }
  if (!loaded.length) return { ok: false, error: 'Could not find the saved quiz to export.' }

  const includeAnswers = options.includeAnswers !== false
  const docTitle =
    options.title?.trim() ||
    (loaded.length === 1
      ? loaded[0].course
        ? `${loaded[0].course} - ${loaded[0].title}`
        : loaded[0].title
      : `Studyhall Quizzes (${loaded.length})`)

  const defaultBase = safeFileName(includeAnswers ? docTitle : `${docTitle} (Blank)`)
  const parentWin =
    BrowserWindow.getFocusedWindow() ??
    BrowserWindow.getAllWindows().find((w) => !w.isDestroyed())

  const dialogOpts: Electron.SaveDialogOptions = {
    title: includeAnswers ? 'Export Quiz PDF' : 'Export Blank Practice PDF',
    defaultPath: join(app.getPath('documents'), `${defaultBase}.pdf`),
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
  }
  const saveResult = parentWin
    ? await dialog.showSaveDialog(parentWin, dialogOpts)
    : await dialog.showSaveDialog(dialogOpts)

  if (saveResult.canceled || !saveResult.filePath) {
    return { ok: false, cancelled: true }
  }

  const outPath = saveResult.filePath.toLowerCase().endsWith('.pdf')
    ? saveResult.filePath
    : `${saveResult.filePath}.pdf`

  const tmpHtml = join(tmpdir(), `studyhall-quiz-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.html`)
  const html = renderQuizPdfHtml(loaded, includeAnswers, docTitle)
  await writeFile(tmpHtml, html, 'utf8')

  const win = new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  try {
    await win.loadFile(tmpHtml)
    // Ensure every embedded base64 diagram finishes decoding before printing
    await win.webContents.executeJavaScript(
      `Promise.all([...document.images].map((img) =>
        img.complete
          ? (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve())
          : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve })
      ))`
    )
    const pdfBuf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.45, bottom: 0.45, left: 0.45, right: 0.45 }
    })
    await writeFile(outPath, pdfBuf)
    exportedPdfPaths.add(outPath)
    return { ok: true, path: outPath }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  } finally {
    if (!win.isDestroyed()) win.destroy()
    await rm(tmpHtml, { force: true }).catch(() => {})
  }
}

export async function openExportedQuizPdf(filePath: string, revealInFolder = false): Promise<boolean> {
  const clean = String(filePath ?? '')
  if (!clean || !exportedPdfPaths.has(clean)) return false
  if (revealInFolder) {
    shell.showItemInFolder(clean)
    return true
  }
  const err = await shell.openPath(clean)
  return !err
}

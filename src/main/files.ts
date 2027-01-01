// Course material files: copied into the app data folder so they survive the
// originals being moved/deleted, served to the UI via the material:// protocol.

import { app, dialog, net, shell, type BrowserWindow } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { create, get, list, update } from './db'
import { ensureLocalFile } from './cloud/sync'
import type { ExamPaper, Material, MaterialCategory, MaterialKind, MaterialPlace, Module, PaperKind, Photo, PickedDoc, Week } from '@shared/types'
import { readDocs } from './docs'
import { withBridge } from './guideBridge'
import { getPrefs } from './prefs'

const dataDir = (): string => app.getPath('userData')

// File types we never launch directly (they'd run code); we reveal them in Explorer instead.
const RISKY = new Set(['.exe', '.bat', '.cmd', '.com', '.msi', '.ps1', '.vbs', '.js', '.jse', '.wsf', '.scr', '.lnk', '.hta', '.reg'])

function kindFor(ext: string): MaterialKind {
  if (ext === '.pdf') return 'pdf'
  if (ext === '.html' || ext === '.htm') return 'html'
  if (['.ppt', '.pptx', '.pps', '.ppsx', '.odp', '.key'].includes(ext)) return 'slides'
  return 'other'
}

function hashFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256')
    createReadStream(path)
      .on('data', (chunk) => h.update(chunk))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject)
  })
}

export function absolutePath(m: { local_path: string | null }): string {
  return join(dataDir(), m.local_path ?? '')
}

export async function importPaths(weekId: string, paths: string[]): Promise<Material[]> {
  const week = get<Week>('weeks', weekId)
  if (!week) throw new Error('Week not found')
  return importMaterials({ moduleId: week.module_id, weekId }, paths)
}

const squash = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** Guess where a file belongs from its name: "CS101_Week3_Lecture.pptx" → module CS101, week 3. */
function guessPlace(fileName: string): { moduleId: string | null; weekId: string | null } {
  const base = fileName.replace(/\.[^.]+$/, '')
  const flat = squash(base)
  const words = ` ${base.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `
  const modules = list<Module>('modules', { archived: 0 })
  const byCode = modules.filter((m) => squash(m.code).length >= 3 && flat.includes(squash(m.code)))
  const byName = modules.filter((m) => m.name.trim().length >= 4 && words.includes(` ${m.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `))
  // Longest code wins ("CS1010" over "CS10"); a unique name match is the fallback.
  const mod = byCode.sort((a, b) => squash(b.code).length - squash(a.code).length)[0] ?? (byName.length === 1 ? byName[0] : null)
  if (!mod) return { moduleId: null, weekId: null }
  const n = Number(/(?:^|[^a-z])(?:week|wk|w)[\s_-]*0?(\d{1,2})(?![0-9])/i.exec(base)?.[1] ?? 0)
  if (!n || n > 30) return { moduleId: mod.id, weekId: null }
  const week = list<Week>('weeks', { module_id: mod.id }).find((w) => w.number === n) ?? create<Week>('weeks', { module_id: mod.id, number: n, title: '' })
  return { moduleId: mod.id, weekId: week.id }
}

/** Worksheets are usually named as such: "Tutorial 3", "Problem set", "Week 2 exercises"… */
const WORKSHEET = /worksheet|tutorial|problem[ _-]?set|\bpset|exercise|homework|assignment|\blab\b|practice|questions?|quiz|seminar[ _-]?task|activity/i
const guessCategory = (name: string): MaterialCategory => (WORKSHEET.test(name) ? 'worksheet' : 'notes')

/** Copy files into the library. With no target, each file is sorted by its name (or left in "Other"). */
export async function importMaterials(target: MaterialPlace | null, paths: string[]): Promise<Material[]> {
  await mkdir(join(dataDir(), 'materials'), { recursive: true })
  const imported: Material[] = []
  for (const src of paths.slice(0, 300)) {
    const info = await stat(src).catch(() => null)
    if (!info?.isFile()) continue // skip folders / missing files
    const ext = extname(src).toLowerCase()
    const name = basename(src)
    const place = target ?? guessPlace(name)
    const rel = `materials/${randomUUID()}${ext}`
    const dest = join(dataDir(), rel)
    await copyFile(src, dest)
    const siblings = place.weekId ? list<Material>('materials', { week_id: place.weekId }).length : list<Material>('materials', { module_id: place.moduleId }).length
    imported.push(
      create<Material>('materials', {
        module_id: place.moduleId,
        week_id: place.weekId,
        title: name.slice(0, name.length - ext.length) || name,
        kind: kindFor(ext),
        file_name: name,
        local_path: rel,
        size_bytes: info.size,
        sha256: await hashFile(dest),
        sort: siblings,
        category: target?.category ?? guessCategory(name),
        sync_file: getPrefs().syncAllFiles ? 1 : 0
      })
    )
  }
  return imported
}

export async function pickMaterials(win: BrowserWindow, target: MaterialPlace | null): Promise<Material[]> {
  const result = await dialog.showOpenDialog(win, {
    title: 'Add materials',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Course materials', extensions: ['pdf', 'html', 'htm', 'ppt', 'pptx', 'odp', 'doc', 'docx', 'odt', 'md', 'txt', 'rtf'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })
  return result.canceled ? [] : importMaterials(target, result.filePaths)
}

/** A material's bytes for the in-app document viewer (Word, PowerPoint, Markdown…). */
export async function readMaterial(id: string): Promise<PickedDoc | null> {
  const m = get<Material>('materials', id)
  if (!m?.local_path) return null
  if (!(await ensureLocalFile(m))) throw new Error('This file isn’t on this device yet. Open Armillary on the PC it was added on, with Wi-Fi sharing on and both on the same Wi-Fi — or turn on “Sync file” there.')
  const [doc] = await readDocs([absolutePath(m)])
  return doc ? { ...doc, name: m.file_name } : null
}

export async function pickAndImport(win: BrowserWindow, weekId: string): Promise<Material[]> {
  const result = await dialog.showOpenDialog(win, {
    title: 'Add course materials',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Course materials', extensions: ['pdf', 'html', 'htm', 'ppt', 'pptx', 'odp', 'doc', 'docx'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })
  if (result.canceled) return []
  return importPaths(weekId, result.filePaths)
}

/** Open in the default Windows app (PowerPoint for slides, etc.). */
export async function openExternal(id: string): Promise<void> {
  const m = get<Material>('materials', id)
  if (!m?.local_path) return
  if (!(await ensureLocalFile(m))) throw new Error('This file isn’t on this device yet. Open Armillary on the PC it was added on, with Wi-Fi sharing on and both on the same Wi-Fi — or turn on “Sync file” there.')
  const path = absolutePath(m)
  if (RISKY.has(extname(path).toLowerCase())) {
    shell.showItemInFolder(path)
    return
  }
  const error = await shell.openPath(path)
  if (error) throw new Error(error)
}

export function showInFolder(id: string): void {
  const m = get<Material>('materials', id)
  if (m?.local_path) shell.showItemInFolder(absolutePath(m))
}

const CONTENT_TYPES: Record<MaterialKind, string> = {
  pdf: 'application/pdf',
  html: 'text/html; charset=utf-8',
  slides: 'application/octet-stream',
  other: 'application/octet-stream'
}

// Uploaded HTML is untrusted: it may run its own inline scripts, but it can't
// load anything from the network and runs in an isolated, origin-less sandbox.
// Interactive study pages (3D models, quizzes, simulations) may load what's built into them
// (data:/blob:), common libraries, fonts and models from the web, and keep their own progress.
// They stay sandboxed in their own material:// origin, so they can't reach the app or your data.
const HTML_CSP =
  "default-src 'none'; " +
  "script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' data: blob: https:; " +
  "style-src 'unsafe-inline' https:; img-src data: blob: https:; font-src data: https:; " +
  "media-src data: blob: https:; connect-src data: blob: https:; worker-src blob: data:; " +
  "sandbox allow-scripts allow-same-origin allow-popups allow-modals"

// ---------- Exam papers ----------

/** Guess what a file is from its name: "2023 Paper 1 mark scheme.pdf" → mark scheme, 2023. */
function guessPaper(name: string): { kind: PaperKind; year: string; title: string } {
  const base = name.replace(/\.[^.]+$/, '')
  const lower = base.toLowerCase()
  const kind: PaperKind = /mark ?scheme|\bms\b|answers?|solutions?|markscheme|marking/.test(lower)
    ? 'mark_scheme'
    : /mock/.test(lower)
      ? 'mock'
      : /practice|worksheet|exercise|problem ?set/.test(lower)
        ? 'practice'
        : 'past_paper'
  const year = /(19|20)\d{2}/.exec(base)?.[0] ?? ''
  return { kind, year, title: base.replace(/[_]+/g, ' ').trim() || name }
}

export async function importPapers(moduleId: string | null, paths: string[]): Promise<ExamPaper[]> {
  await mkdir(join(dataDir(), 'papers'), { recursive: true })
  const out: ExamPaper[] = []
  for (const src of paths.slice(0, 100)) {
    const info = await stat(src).catch(() => null)
    if (!info?.isFile()) continue
    const ext = extname(src).toLowerCase()
    const rel = `papers/${randomUUID()}${ext}`
    const dest = join(dataDir(), rel)
    await copyFile(src, dest)
    const name = basename(src)
    const g = guessPaper(name)
    out.push(
      create<ExamPaper>('exam_papers', {
        module_id: moduleId,
        title: g.title,
        kind: g.kind,
        year: g.year,
        file_name: name,
        local_path: rel,
        size_bytes: info.size,
        sha256: await hashFile(dest)
      })
    )
  }
  // Pair mark schemes with papers of the same module + year + similar name.
  const all = list<ExamPaper>('exam_papers', moduleId ? { module_id: moduleId } : { module_id: null })
  const norm = (t: string): string => t.toLowerCase().replace(/mark ?scheme|markscheme|\bms\b|answers?|solutions?|question ?paper|\bqp\b|[^a-z0-9]/g, '')
  for (const p of out) {
    if (p.paired_id) continue
    const want = p.kind === 'mark_scheme' ? (k: PaperKind) => k !== 'mark_scheme' : (k: PaperKind) => k === 'mark_scheme'
    const match = all.find((o) => o.id !== p.id && !o.paired_id && want(o.kind) && o.year === p.year && norm(o.title) === norm(p.title))
    if (match) {
      update('exam_papers', p.id, { paired_id: match.id })
      update('exam_papers', match.id, { paired_id: p.id })
    }
  }
  return out
}

export async function pickPapers(win: BrowserWindow, moduleId: string | null): Promise<ExamPaper[]> {
  const result = await dialog.showOpenDialog(win, {
    title: 'Add past papers, mark schemes and practice sheets',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Papers', extensions: ['pdf', 'docx', 'doc', 'pptx', 'ppt', 'html', 'htm', 'txt', 'md', 'odt'] },
      { name: 'All files', extensions: ['*'] }
    ]
  })
  if (result.canceled) return []
  return importPapers(moduleId, result.filePaths)
}

/** The paper's file, read (and converted if it's an old Office format) for question finding. */
export async function paperDoc(id: string): Promise<PickedDoc | null> {
  const p = get<ExamPaper>('exam_papers', id)
  if (!p?.local_path) return null
  if (!(await ensureLocalFile(p, 'exam_papers'))) throw new Error('This file isn’t on this device yet. Open Armillary on the PC it was added on, with Wi-Fi sharing on and both on the same Wi-Fi — or turn on “Sync file” there.')
  const [doc] = await readDocs([absolutePath(p)])
  return doc ? { ...doc, name: p.file_name } : null
}

export async function openPaperExternal(id: string): Promise<void> {
  const p = get<ExamPaper>('exam_papers', id)
  if (!p?.local_path) return
  if (!(await ensureLocalFile(p, 'exam_papers'))) throw new Error('This file isn’t on this device yet. Open Armillary on the PC it was added on, with Wi-Fi sharing on and both on the same Wi-Fi — or turn on “Sync file” there.')
  const path = absolutePath(p)
  if (RISKY.has(extname(path).toLowerCase())) return shell.showItemInFolder(path)
  const error = await shell.openPath(path)
  if (error) throw new Error(error)
}

/** Handler for material://local/<id>/<file name> — streams a material (or exam paper) file to the UI.
 *  (The file name is only there so the PDF viewer shows it.) */
// ---------- Photos (journal + memories) ----------

/** Save a photo the app has already resized (JPEG bytes) into the data folder. */
export async function savePhoto(data: Uint8Array): Promise<{ local_path: string; size_bytes: number }> {
  if (!(data instanceof Uint8Array) || data.length > 15_000_000) throw new Error('That picture is too large.')
  // Only JPEG/PNG/WebP bytes are accepted (checked by their magic numbers).
  const jpeg = data[0] === 0xff && data[1] === 0xd8
  const png = data[0] === 0x89 && data[1] === 0x50
  const webp = data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50
  if (!jpeg && !png && !webp) throw new Error('Not a picture.')
  await mkdir(join(dataDir(), 'photos'), { recursive: true })
  const rel = `photos/${randomUUID()}.${jpeg ? 'jpg' : png ? 'png' : 'webp'}`
  await writeFile(join(dataDir(), rel), data)
  return { local_path: rel, size_bytes: data.length }
}

const IMAGE_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }

export async function serveMaterial(request: Request): Promise<Response> {
  const id = new URL(request.url).pathname.split('/')[1] ?? ''
  const photo = get<Photo>('photos', id)
  if (photo?.local_path) {
    await ensureLocalFile(photo, 'photos') // added on another device: fetch it from the cloud first
    const file = await net.fetch(pathToFileURL(join(dataDir(), photo.local_path)).toString()).catch(() => null)
    if (!file?.ok) return new Response('This photo hasn’t reached this device yet.', { status: 404 })
    return new Response(file.body, { headers: { 'content-type': IMAGE_TYPES[extname(photo.local_path)] ?? 'image/jpeg', 'x-content-type-options': 'nosniff' } })
  }
  const paper = get<ExamPaper>('exam_papers', id)
  const m: Material | null =
    get<Material>('materials', id) ??
    (paper ? ({ ...paper, kind: kindFor(extname(paper.local_path ?? '').toLowerCase()) } as unknown as Material) : null)
  if (!m?.local_path) return new Response('Not found', { status: 404 })
  if (!(await ensureLocalFile(m, paper ? 'exam_papers' : 'materials'))) {
    return new Response('This file isn’t on this device yet. Open Armillary on the PC it was added on, with Wi-Fi sharing on and both on the same Wi-Fi — or turn on “Sync file” there.', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' }
    })
  }
  const file = await net.fetch(pathToFileURL(absolutePath(m)).toString())
  if (!file.ok) return new Response('Missing file', { status: 404 })
  const headers: Record<string, string> = {
    'content-type': IMAGE_TYPES[extname(m.local_path).toLowerCase().replace('.jpeg', '.jpg')] ?? CONTENT_TYPES[m.kind],
    'x-content-type-options': 'nosniff'
  }
  if (m.kind === 'html') headers['content-security-policy'] = HTML_CSP
  // (a guide opened beside the chat: with the little script that says what you're reading, guideBridge.ts)
  if (m.kind === 'html' && new URL(request.url).searchParams.has('guide')) return new Response(withBridge(await file.text()), { headers })
  return new Response(file.body, { headers })
}

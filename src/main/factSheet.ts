// Each course file read once, without Claude: its words as short numbered lines (repeated headers, page numbers and
// logos left out), kept on disk until the file changes. The chat, refreshers and Maker all read this instead of the
// whole file, so the same slides don't cost your Claude plan twice.
import { app } from 'electron'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { docText } from './docText'
import { absolutePath } from './files'

export type Line = { where: string; text: string }
type Kept = { key: string; lines: Line[] }
const dir = (): string => join(app.getPath('userData'), 'facts')
const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[•\-–*▪●○>\s]+/, '').trim()

/** Pure, so it can be tested: a file's text as lines, each with the slide or page it's on. */
export function toLines(text: string): Line[] {
  const out: Line[] = []
  let where = ''
  const on = new Map<string, Set<string>>()
  for (const raw of text.split('\n')) {
    const head = /^(Slide|Page) (\d+):$/.exec(raw.trim())
    if (head) {
      where = `${head[1]} ${head[2]}`
      continue
    }
    const t = tidy(raw)
    if (t.length < 3 || /^\d+$/.test(t) || /^(page|slide) \d+/i.test(t) || /^(https?:|www\.)\S+$/i.test(t)) continue
    const k = t.toLowerCase()
    const seen = on.get(k) ?? on.set(k, new Set()).get(k)!
    if (seen.has(where) && where) continue
    seen.add(where)
    out.push({ where, text: t })
  }
  // (the same words on a third of the slides, at least 4 of them, are a footer)
  const places = new Set(out.map((l) => l.where)).size
  const footer = new Set([...on].filter(([, s]) => s.size >= Math.max(4, places / 3)).map(([k]) => k))
  return out.filter((l) => !footer.has(l.text.toLowerCase()))
}

export async function factSheet(m: { id: string; local_path: string | null; file_name: string }): Promise<Line[]> {
  if (!m.local_path) return []
  const path = absolutePath(m as Parameters<typeof absolutePath>[0])
  const info = await stat(path).catch(() => null)
  if (!info) return []
  const key = `2:${m.local_path}:${info.size}:${Math.round(info.mtimeMs)}`
  const file = join(dir(), `${m.id}.json`)
  const old = await readFile(file, 'utf8').then((t) => JSON.parse(t) as Kept).catch(() => null)
  if (old?.key === key) return old.lines
  const lines = toLines(await docText(path, 400_000))
  await mkdir(dir(), { recursive: true })
  await writeFile(file, JSON.stringify({ key, lines } satisfies Kept))
  return lines
}
/** The same as text, for a prompt. */
export async function sheetText(m: { id: string; local_path: string | null; file_name: string }, max: number): Promise<string> {
  const lines = await factSheet(m)
  let at = ''
  return lines
    .map((l) => (l.where !== at ? ((at = l.where), `${l.where}:\n${l.text}`) : l.text))
    .join('\n')
    .slice(0, max)
}

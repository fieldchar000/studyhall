// The phone extras that live in Android itself (StudyPhonePlugin.java): quizzes you answer in the notification, the
// home-screen widget, things shared to the app from other apps, and handing a question to the Claude app.

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { QuizAsk } from '../main/recallQuiz'
import { phonePack, savePackAnswers } from '../main/phonePack'
import type { PhoneNudge } from '../main/phoneQuiz'
import { registerPicked } from './storage'

type SharedFile = { name?: string; type?: string; uri?: string; size?: number; error?: string }
interface StudyPhone {
  setPack(o: { json: string }): Promise<void>
  takeAnswers(): Promise<{ json: string }>
  takeShared(): Promise<{ shared: { text: string; subject: string; files: SharedFile[] } | null }>
  takeTapped(): Promise<{ tapped: { page: string; ask?: string | null } | null }>
  askClaude(o: { text: string }): Promise<{ how: 'app' | 'web' }>
  shareFile(o: { name: string; text: string }): Promise<void>
  test(): Promise<void>
  addListener(name: 'shared' | 'tapped', f: () => void): Promise<PluginListenerHandle>
}
const native = Capacitor.isNativePlatform()
const plugin = registerPlugin<StudyPhone>('StudyPhone')

/** Hands Android the pack; returns the reminders it can't ask in place (they're scheduled the old way). */
export async function sendPack(): Promise<PhoneNudge[]> {
  const { pack, rest } = phonePack()
  if (native) await plugin.setPack({ json: JSON.stringify(pack) })
  return rest
}
export const testNudge = async (): Promise<boolean> => {
  if (!native || !phonePack().pack.nudges.length) return false
  await sendPack()
  await plugin.test()
  return true
}
/** Answers given while the app was closed. */
export async function collectAnswers(): Promise<number> {
  return native ? savePackAnswers((await plugin.takeAnswers()).json) : 0
}

export type Shared = { text: string; subject: string; files: { name: string; path: string; type: string }[]; errors: string[] }
export async function takeShared(): Promise<Shared | null> {
  const s = native ? (await plugin.takeShared()).shared : null
  if (!s) return null
  const files: Shared['files'] = []
  const errors: string[] = []
  for (const f of s.files) {
    if (!f.uri || !f.name) {
      errors.push(f.error ?? 'One file couldn’t be read.')
      continue
    }
    const data = await (await fetch(Capacitor.convertFileSrc(f.uri))).blob()
    // (some apps send a file with no ending: take it from its type)
    const name = /\.\w{2,5}$/.test(f.name) ? f.name : `${f.name}.${{ 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'text/html': 'html' }[f.type ?? ''] ?? 'bin'}`
    files.push({ name, type: f.type ?? '', path: registerPicked(new File([data], name, { type: f.type })) })
  }
  return { text: s.text, subject: s.subject, files, errors }
}

export function onPhone(h: { shared: () => void; tapped: (t: { page: string; ask: QuizAsk | null }) => void }): void {
  if (!native) return
  const tap = async (): Promise<void> => {
    const t = (await plugin.takeTapped()).tapped
    if (!t) return
    let ask: QuizAsk | null = null
    try {
      ask = t.ask ? (JSON.parse(t.ask) as QuizAsk) : null
    } catch {
      /* opens the page on its own */
    }
    h.tapped({ page: t.page, ask })
  }
  void plugin.addListener('shared', h.shared)
  void plugin.addListener('tapped', () => void tap())
  void tap()
  h.shared()
}
export const askClaude = (text: string): Promise<{ how: 'app' | 'web' }> => plugin.askClaude({ text })
export const shareFile = (name: string, text: string): Promise<void> => plugin.shareFile({ name, text })

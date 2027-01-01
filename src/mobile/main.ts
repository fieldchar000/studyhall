// The phone's "main process": the same database, sync, timer and reminders as the PC
// (src/main), started in the order src/main/index.ts uses, minus the PC-only parts
// (tray, quick-capture shortcut, windows, auto-start).

import { App } from '@capacitor/app'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { Material, Photo, ExamPaper } from '@shared/types'
import { SYNC_TABLES } from '@shared/sync'
import { get, onDbChange, openDb, setWriteGuard } from '../main/db'
import { queueQuiz, type QuizAsk } from '../main/recallQuiz'
import { phoneQuizHooks, planNudges, type PhoneNudge } from '../main/phoneQuiz'
import { askClaude, collectAnswers, onPhone, sendPack, shareFile, takeShared, testNudge } from './phone'
import { assignNudges } from '../main/assignShared'
import { cloudStatus, currentUserId, onAccountChange, restoreSession } from '../main/cloud/account'
import { guardWrite, startLive, stopLive } from '../main/cloud/social'
import { configureSync, ensureLocalFile, fetchMissingFiles, requestSync } from '../main/cloud/sync'
import { startFeedRefresh } from '../main/feeds'
import { refreshSubscriptions } from '../main/ics'
import { currentSenderId, registerIpc } from '../main/ipc'
import { getPrefs } from '../main/prefs'
import { checkDeadlines } from '../main/reminders'
import { checkLifeReminders } from '../main/lifeReminders'
import * as timer from '../main/timer'
import { initUpdater } from './overrides/updater'
import { broadcast } from './shims/electron'
import { flushAll } from './shims/sqlite'
import { exists, fileUrl } from './storage'

// ---------- Notifications ----------

let notifyId = 1
let asked = false
async function allowed(): Promise<boolean> {
  let p = await LocalNotifications.checkPermissions()
  if (p.display !== 'granted' && !asked) p = await LocalNotifications.requestPermissions()
  asked = true
  return p.display === 'granted'
}
async function notify(title: string, body: string, page?: string): Promise<void> {
  try {
    await allowed()
    await LocalNotifications.schedule({ notifications: [{ id: notifyId++, title, body, extra: { page } }] })
  } catch {
    /* notifications are a nicety */
  }
}

// ---------- Quiz reminders: handed to Android days ahead, so they come with Armillary closed ----------

const QUIZ_ID = 7000 // (this block of ids is ours: 7000–7099)
let planned = ''
let planTimer: ReturnType<typeof setTimeout> | undefined
async function planQuizzes(): Promise<void> {
  try {
    // The ones with a question are answered right in the notification (phone.ts); the rest open the app.
    const plan = await sendPack()
    // (only the times matter: the question shown is picked afresh each time, so it isn't a change)
    const key = JSON.stringify(plan.map((n) => [n.at, n.kind, n.ask?.modules]))
    if (key === planned) return
    if (planNudges().length && !(await allowed())) return
    const old = (await LocalNotifications.getPending()).notifications.filter((n) => n.id >= QUIZ_ID && n.id < QUIZ_ID + 100)
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })
    if (plan.length) {
      await LocalNotifications.createChannel({ id: 'quiz', name: 'Quick quizzes', description: 'After class, every few hours, and the daily recall', importance: 4 })
      await LocalNotifications.schedule({ notifications: plan.map((n, i) => quizNote(QUIZ_ID + i, n)) })
    }
    planned = key
  } catch (e) {
    console.warn('Quiz reminders:', e)
  }
}
const quizNote = (id: number, n: PhoneNudge): Parameters<typeof LocalNotifications.schedule>[0]['notifications'][number] => ({
  id,
  title: n.title,
  body: n.body,
  largeBody: n.body,
  channelId: 'quiz',
  schedule: { at: new Date(n.at), allowWhileIdle: true },
  isExactNotification: false, // (a few minutes late is fine; exact would need a permission from Android's settings)
  extra: { page: 'recall', ask: n.ask }
})
// The same for assignments: four days before, the day of each step, and the evening before (ids 7300–7349).
const WORK_ID = 7300
let plannedWork = ''
async function planWork(): Promise<void> {
  try {
    const plan = getPrefs().notifyDeadlines ? assignNudges() : []
    const key = JSON.stringify(plan)
    if (key === plannedWork) return
    if (plan.length && !(await allowed())) return
    const old = (await LocalNotifications.getPending()).notifications.filter((n) => n.id >= WORK_ID && n.id < WORK_ID + 50)
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })
    if (plan.length) {
      await LocalNotifications.createChannel({ id: 'work', name: 'Assignments', description: 'Four days before one is due, and the step for each day', importance: 4 })
      await LocalNotifications.schedule({
        notifications: plan.map((n, i) => ({ id: WORK_ID + i, title: n.title, body: n.body, largeBody: n.body, channelId: 'work', schedule: { at: new Date(n.at), allowWhileIdle: true }, isExactNotification: false, extra: { page: 'assignments' } }))
      })
    }
    plannedWork = key
  } catch (e) {
    console.warn('Assignment reminders:', e)
  }
}
/** Plan again shortly (many changes at once count as one). */
function replan(): void {
  clearTimeout(planTimer)
  planTimer = setTimeout(() => void planQuizzes().then(planWork), 2500)
}

// A tapped reminder opens its page, and starts its quiz. (Tapped with the app closed: once the screen is up.)
let uiUp = false
let tapped: { page?: string; ask?: QuizAsk | null } | null = null
function openTapped(): void {
  if (!uiUp || !tapped) return
  const t = tapped
  tapped = null
  if (t.ask) queueQuiz(t.ask)
  if (t.page) broadcast('app:navigate', t.page)
  if (t.ask) setTimeout(() => broadcast('recall:start'), 300)
}
export function uiStarted(): void {
  uiUp = true
  openTapped()
  onPhone({
    shared: () => window.dispatchEvent(new Event('studyhall:shared')),
    tapped: (t) => {
      tapped = t
      openTapped()
    }
  })
  void collectAnswers().catch(() => {})
}

// ---------- Files for <img>/<iframe> (the PC uses material:// for this) ----------

const fetching = new Set<string>()
function fileSrc(id: string): string {
  const photo = get<Photo>('photos', id)
  const material = photo ? null : get<Material>('materials', id)
  const paper = photo || material ? null : get<ExamPaper>('exam_papers', id)
  const row = photo ?? material ?? paper
  const table = photo ? 'photos' : material ? 'materials' : 'exam_papers'
  if (!row?.local_path) return ''
  if (exists(`/sh/${row.local_path}`)) return fileUrl(row.local_path)
  // Not on this phone yet: fetch it from the cloud, then tell the screen to look again.
  if (!fetching.has(id)) {
    fetching.add(id)
    void ensureLocalFile(row, table).then((ok) => {
      if (ok) broadcast('db:changed', table)
      else setTimeout(() => fetching.delete(id), 60_000)
    })
  }
  return ''
}

/** Changes to these move the quiz reminders. */
const PLAN_TABLES = new Set(['*', 'timetable_slots', 'events', 'modules', 'quiz_questions', 'paper_attempts', 'tasks', 'notes'])

export function startMain(): void {
  openDb()
  phoneQuizHooks.changed = replan
  phoneQuizHooks.test = async () => {
    if (!(await allowed())) return 'Notifications are off for Armillary. Turn them on in Android Settings → Apps → Armillary → Notifications.'
    if (await testNudge()) return 'Coming in about 10 seconds. Close the app, then answer it right there.'
    const n = planNudges().find((x) => x.kind !== 'daily') ?? { at: '', kind: 'quick' as const, title: 'Quick one', body: 'This is how a quiz reminder looks. Tap to try one.', ask: { size: 'micro' as const } }
    await LocalNotifications.createChannel({ id: 'quiz', name: 'Quick quizzes', importance: 4 })
    await LocalNotifications.schedule({ notifications: [quizNote(QUIZ_ID + 200, { ...n, at: new Date(Date.now() + 10_000).toISOString() })] })
    return 'Coming in about 10 seconds. Close the app to see it arrive.'
  }
  replan()

  registerIpc([location.origin], {
    onCalendarUpdated: () => broadcast('calendar:updated'),
    hideCapture: () => {},
    shortcutStatus: () => ({ accelerator: '', registered: false })
  })

  // Local edits to synced tables upload shortly; changes made elsewhere refresh the screen.
  onDbChange((table) => {
    if (currentUserId() && (table === '*' || (SYNC_TABLES as readonly string[]).includes(table))) requestSync()
    if (currentSenderId === null) broadcast('db:changed', table)
    if (PLAN_TABLES.has(table)) replan()
  })
  setWriteGuard(guardWrite)
  configureSync({
    onStatus: () => broadcast('cloud:status', cloudStatus()),
    onApplied: (tables) => {
      tables.forEach((t) => broadcast('db:changed', t))
      if (tables.some((t) => PLAN_TABLES.has(t))) replan()
    }
  })
  onAccountChange(() => {
    broadcast('cloud:status', cloudStatus())
    broadcast('db:changed', '*')
    if (currentUserId())
      startLive((table) => broadcast('cloud:event', table))
    else stopLive()
  })
  void restoreSession()

  startFeedRefresh(() => broadcast('feeds:changed'))
  initUpdater((s) => broadcast('app:update', s))

  timer.initTimer(
    (state, _remaining, changed) => {
      if (changed) broadcast('timer:state', state)
    },
    (title, body) => {
      if (getPrefs().notifyTimer) void notify(title, body, 'focus')
    }
  )

  const refresh = (): void =>
    void refreshSubscriptions().then(() => {
      broadcast('calendar:updated')
      replan()
    })
  setTimeout(refresh, 3000)
  setInterval(refresh, 30 * 60 * 1000)
  const remind = (): void => {
    checkDeadlines((title, body) => void notify(title, body, 'home'))
    checkLifeReminders((title, body, page) => void notify(title, body, page))
  }
  setTimeout(remind, 10_000)
  setInterval(remind, 60_000)

  // Course files and photos: copy any that are missing from your PC while on the same Wi-Fi.
  let fetching = false
  const fetchRound = async (): Promise<void> => {
    if (fetching || getPrefs().lanAutoFetch === false) return
    fetching = true
    try {
      const r = await fetchMissingFiles(25)
      if (r.fetched) ['materials', 'exam_papers', 'photos'].forEach((t) => broadcast('db:changed', t))
    } finally {
      fetching = false
    }
  }
  setTimeout(() => void fetchRound(), 15_000)
  setInterval(() => void fetchRound(), 2 * 60 * 1000)

  // Phone life cycle: save when leaving the app, catch up when coming back.
  void App.addListener('pause', () => void flushAll())
  void App.addListener('resume', () => {
    if (currentUserId()) requestSync()
    void fetchRound()
    void collectAnswers().catch(() => {})
    replan()
    broadcast('db:changed', '*')
  })
  void LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    tapped = (a.notification.extra as typeof tapped) ?? null
    openTapped()
  })
  window.addEventListener('pagehide', () => void flushAll())
  // Android back button: the UI handles it (menu, dialogs, previous page); otherwise leave the app.
  void App.addListener('backButton', () => {
    const ev = new Event('studyhall:back', { cancelable: true })
    window.dispatchEvent(ev)
    if (!ev.defaultPrevented) void App.minimizeApp()
  })

  // What the screen needs that only the phone has.
  ;(window as unknown as { __studyhallMobile: unknown }).__studyhallMobile = { platform: 'android', fileSrc, takeShared, askClaude, shareFile }
}

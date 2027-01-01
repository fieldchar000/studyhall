// Assignments as the PC and the phone both see them: a task labelled "Assignment", its steps (subtasks labelled
// "Step"), its plan (a note called "Plan: …") and your draft ("Draft: …"). All of it syncs. The PC makes the plan
// (assignments.ts, it needs Claude); reminders are worked out here, so the phone can hand them to Android days ahead.
import { getDb } from './db'

export const ASSIGNMENT = 'Assignment'
export const STEP = 'Step'
export const planTitle = (task: string): string => `Plan: ${task}`.slice(0, 120)
export const draftTitle = (task: string): string => `Draft: ${task}`.slice(0, 120)

export type AssignTask = { id: string; title: string; due_at: string; module_id: string | null; labels: string }
export function openAssignments(now = Date.now(), days = 60): AssignTask[] {
  return getDb()
    .prepare(
      `SELECT id, title, due_at, module_id, labels FROM tasks
       WHERE deleted_at IS NULL AND status != 'done' AND parent_task_id IS NULL AND labels LIKE '%"${ASSIGNMENT}"%' AND due_at > ? AND due_at < ? ORDER BY due_at`
    )
    .all(new Date(now).toISOString(), new Date(now + days * 864e5).toISOString()) as unknown as AssignTask[]
}
export const stepsOf = (taskId: string): { id: string; title: string; due_at: string | null; status: string }[] =>
  getDb().prepare(`SELECT id, title, due_at, status FROM tasks WHERE deleted_at IS NULL AND parent_task_id = ? ORDER BY sort, due_at`).all(taskId) as unknown as { id: string; title: string; due_at: string | null; status: string }[]
export const noteCalled = (title: string): { id: string } | undefined => getDb().prepare(`SELECT id FROM notes WHERE deleted_at IS NULL AND title = ? ORDER BY updated_at DESC LIMIT 1`).get(title) as { id: string } | undefined

export type AssignNudge = { key: string; at: string; title: string; body: string }
const at = (ms: number, h: number): number => {
  const d = new Date(ms)
  d.setHours(h, 0, 0, 0)
  return d.getTime()
}
const DAY = 864e5
/** Reminders from now on: four days before (5 pm), each day with a step to do (6 pm), and the evening before. At most
 *  one a day per assignment. */
export function assignNudges(now = Date.now()): AssignNudge[] {
  const out: AssignNudge[] = []
  for (const a of openAssignments(now, 21)) {
    const due = Date.parse(a.due_at)
    const steps = stepsOf(a.id)
    const left = steps.filter((s) => s.status !== 'done')
    const ready = !!noteCalled(planTitle(a.title))
    const days = new Map<string, AssignNudge>()
    const put = (when: number, kind: string, title: string, body: string): void => {
      if (when <= now || when >= due) return
      days.set(new Date(when).toDateString(), { key: `${a.id}:${kind}:${a.due_at}`, at: new Date(when).toISOString(), title, body })
    }
    // (later ones replace earlier ones on the same day)
    for (const s of left) if (s.due_at) put(at(Date.parse(s.due_at), 18), `step:${s.id}`, a.title, `Today’s step: ${s.title}`)
    put(
      at(due - 4 * DAY, 17),
      'four',
      `Due in 4 days: ${a.title}`,
      ready ? `Your outline and steps are ready.${left[0] ? ` First: ${left[0].title}` : ''}` : 'Open Armillary on your laptop and it gathers the brief, the right slides and an outline.'
    )
    put(at(due - DAY, 18), 'one', `Due tomorrow: ${a.title}`, steps.length ? (left.length ? `${left.length} step${left.length > 1 ? 's' : ''} left. Next: ${left[0].title}` : 'All steps done. Submit it on PoliteMall if you haven’t.') : 'Have you submitted it?')
    out.push(...days.values())
  }
  return out.sort((x, y) => x.at.localeCompare(y.at)).slice(0, 40)
}

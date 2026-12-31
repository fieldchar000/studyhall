// Sharing (modules, notes, a partner's plans board) and live updates for it. Chat, servers, video rooms and the
// Friends page were removed; what was already shared keeps working.
// Every call runs as the signed-in user; Row Level Security in the database decides what's allowed.

import type { RealtimeChannel } from '@supabase/supabase-js'
import type { Friend, InviteCheck, ShareRow } from '@shared/cloud'
import { getDb } from '../db'
import { currentUserId } from './account'
import { supabase } from './client'
import { pruneUnshared, requestSync, resetCursors } from './sync'

/** Throw Supabase errors with a readable message. */
async function run<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(error.message)
  return data
}

const me = (): string => {
  const id = currentUserId()
  if (!id) throw new Error('Sign in first (Settings → Account).')
  return id
}

// ---------- names (cached) ----------

const names = new Map<string, { display_name: string; username: string }>()
async function loadNames(ids: (string | null)[]): Promise<void> {
  const missing = [...new Set(ids.filter((x): x is string => !!x && !names.has(x)))]
  if (!missing.length) return
  const rows = await run(supabase().from('user_directory').select('id, display_name, username').in('id', missing))
  for (const r of rows ?? []) names.set(r.id, { display_name: r.display_name, username: r.username })
}
const nameOf = (id: string | null): string => (id ? (names.get(id)?.display_name ?? 'Someone') : 'Deleted user')

/** Creating an account needs an invite code. */
export const checkInvite = async (code: string): Promise<InviteCheck> =>
  (await run(supabase().rpc('check_invite', { p_code: code.trim().toUpperCase() }))) as InviteCheck

/** People you connected with before: who things can be shared with. */
export async function friends(): Promise<Friend[]> {
  me()
  return (await run(supabase().rpc('friends_overview'))) as Friend[]
}

// ---------- sharing ----------

let editableNotes = new Set<string>()
export const canEditSharedNote = (id: string): boolean => editableNotes.has(id)
let planOwners = new Set<string>()
/** Someone shared their plans board with us (so we may edit their plans). */
export const canEditSharedPlans = (ownerId: string): boolean => planOwners.has(ownerId)

async function withNames(rows: ShareRow[]): Promise<ShareRow[]> {
  await loadNames(rows.flatMap((r) => [r.owner_id, r.shared_with]))
  return rows.map((r) => ({ ...r, owner_name: nameOf(r.owner_id), with_name: nameOf(r.shared_with) }))
}

export async function sharesFor(type: 'module' | 'note' | 'plans', id: string): Promise<ShareRow[]> {
  me()
  return withNames((await run(supabase().from('shares').select('*').eq('resource_type', type).eq('resource_id', id))) as ShareRow[])
}

export async function share(type: 'module' | 'note' | 'plans', id: string, userId: string, permission: 'view' | 'edit'): Promise<void> {
  me()
  // Make sure the module/note itself is uploaded first (the database checks you own it).
  const { syncNow } = await import('./sync')
  await syncNow()
  await run(supabase().from('shares').insert({ resource_type: type, resource_id: id, shared_with: userId, permission: type === 'module' ? 'view' : type === 'plans' ? 'edit' : permission }))
}

export async function unshare(shareId: string): Promise<void> {
  await run(supabase().from('shares').delete().eq('id', shareId))
}

let knownIncoming = ''
/** Things others shared with me. Also keeps local copies in step with what's still shared. */
export async function sharedWithMe(): Promise<ShareRow[]> {
  const uid = me()
  const rows = (await run(supabase().from('shares').select('*').eq('shared_with', uid))) as ShareRow[]
  editableNotes = new Set(rows.filter((r) => r.resource_type === 'note' && r.permission === 'edit').map((r) => r.resource_id))
  planOwners = new Set(rows.filter((r) => r.resource_type === 'plans').map((r) => r.owner_id))
  const key = rows.map((r) => `${r.id}:${r.permission}`).sort().join(',')
  if (key !== knownIncoming) {
    // Something new was shared (or unshared): re-download the shareable tables and drop what's gone.
    knownIncoming = key
    pruneUnshared(new Set(rows.filter((r) => r.resource_type === 'module').map((r) => r.resource_id)), new Set(rows.filter((r) => r.resource_type === 'note').map((r) => r.resource_id)), planOwners)
    resetCursors(['modules', 'weeks', 'materials', 'assessments', 'notes', 'plans'])
    requestSync()
  }
  return withNames(rows)
}

// ---------- live updates ----------

let channel: RealtimeChannel | null = null

export function startLive(emit: (table: string) => void): void {
  stopLive()
  channel = supabase().channel('studyhall-live')
  channel.on('postgres_changes', { event: '*', schema: 'public', table: 'shares' }, () => {
    emit('shares')
    void sharedWithMe().catch(() => {})
  })
  channel.subscribe()
  void sharedWithMe().catch(() => {})
}

export function stopLive(): void {
  if (channel) void supabase().removeChannel(channel)
  channel = null
  editableNotes = new Set()
  planOwners = new Set()
  knownIncoming = ''
}

/** Rows owned by someone else are read-only, except notes they shared with edit rights. */
export function guardWrite(table: string, row: { owner_id?: string; module_id?: unknown; id?: unknown } | null, kind: 'update' | 'delete' | 'create'): void {
  const uid = currentUserId()
  if (!uid || !row) return
  if (kind === 'create') {
    if (['weeks', 'materials', 'assessments'].includes(table) && typeof row.module_id === 'string') {
      const owner = (getDb().prepare('SELECT owner_id FROM modules WHERE id = ?').get(row.module_id) as { owner_id: string } | undefined)?.owner_id
      if (owner && owner !== uid) throw new Error('Shared modules are read-only.')
    }
    return
  }
  if (row.owner_id && row.owner_id !== uid) {
    if (table === 'notes' && kind === 'update' && canEditSharedNote(String(row.id))) return
    if (table === 'plans' && canEditSharedPlans(row.owner_id)) return // a shared plans board (edit or remove)
    throw new Error('This was shared with you read-only.')
  }
}

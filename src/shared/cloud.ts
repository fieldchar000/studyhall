// Types for cloud features (account, sync, sharing). Shared by main + UI.

export type SyncState = 'off' | 'syncing' | 'synced' | 'offline' | 'error'

export interface CloudStatus {
  configured: boolean
  signedIn: boolean
  userId: string | null
  username: string | null
  displayName: string | null
  isAdmin: boolean
  sync: SyncState
  pending: number // local changes not yet uploaded
  lastSyncAt: string | null
  error: string | null
}

export interface InviteCheck {
  valid: boolean
  kind?: 'friend' | 'server'
  inviter?: string | null
  server?: string | null
}

export interface Friend {
  user_id: string
  username: string
  display_name: string
  status: 'online' | 'focusing' | 'break' | 'offline'
  focus_ends_at: string | null
  last_seen: string | null
}

export interface ShareRow {
  id: string
  resource_type: 'module' | 'note' | 'plans'
  resource_id: string
  owner_id: string
  shared_with: string
  permission: 'view' | 'edit'
  owner_name?: string
  with_name?: string
}

export interface CloudApi {
  status(): Promise<CloudStatus>
  onStatus(cb: (s: CloudStatus) => void): () => void
  signUp(p: { username: string; password: string; displayName: string; inviteCode: string }): Promise<CloudStatus>
  signIn(username: string, password: string): Promise<CloudStatus>
  signOut(): Promise<void>
  changePassword(current: string, next: string): Promise<void>
  /** Admin only: returns a temporary password to give to that person. */
  adminResetPassword(username: string): Promise<string>
  setDisplayName(name: string): Promise<void>
  syncNow(): Promise<void>
  checkInvite(code: string): Promise<InviteCheck>
  friends(): Promise<Friend[]>
  sharesFor(type: 'module' | 'note' | 'plans', id: string): Promise<ShareRow[]>
  share(type: 'module' | 'note' | 'plans', id: string, userId: string, permission: 'view' | 'edit'): Promise<void>
  unshare(shareId: string): Promise<void>
  sharedWithMe(): Promise<ShareRow[]>
  storageUsed(): Promise<number>
  /** A cloud table changed (Realtime) — reload whatever shows it. */
  onEvent(cb: (table: string) => void): () => void
}

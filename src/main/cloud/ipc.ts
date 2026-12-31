// IPC for cloud features. Inputs are checked here; the database checks permissions again (RLS).

import type { IpcMainInvokeEvent } from 'electron'
import { adminResetPassword, changePassword, cloudStatus, setDisplayName, signIn, signOut, signUp } from './account'
import * as social from './social'
import { storageUsed, syncNow } from './sync'

type Handle = (channel: string, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown) => void

const str = (v: unknown, max = 200): string => String(v ?? '').slice(0, max)
const ID = /^[0-9a-f-]{36}$/i
const id = (v: unknown): string => {
  const s = str(v, 40)
  if (!ID.test(s)) throw new Error('Bad id')
  return s
}
const oneOf = <T extends string>(v: unknown, options: readonly T[]): T => {
  if (!options.includes(v as T)) throw new Error('Bad value')
  return v as T
}

export function registerCloudIpc(handle: Handle): void {
  handle('cloud:status', () => cloudStatus())
  handle('cloud:signUp', (_e, p: Record<string, unknown>) =>
    signUp({ username: str(p?.username, 20), password: str(p?.password, 200), displayName: str(p?.displayName, 40), inviteCode: str(p?.inviteCode, 20) })
  )
  handle('cloud:signIn', (_e, u: string, pw: string) => signIn(str(u, 20), str(pw, 200)))
  handle('cloud:signOut', () => signOut())
  handle('cloud:changePassword', (_e, cur: string, next: string) => changePassword(str(cur, 200), str(next, 200)))
  handle('cloud:adminResetPassword', (_e, u: string) => adminResetPassword(str(u, 20)))
  handle('cloud:setDisplayName', (_e, n: string) => setDisplayName(str(n, 40)))
  handle('cloud:syncNow', () => syncNow())
  handle('cloud:storageUsed', () => storageUsed())

  handle('cloud:checkInvite', (_e, code: string) => social.checkInvite(str(code, 20)))
  handle('cloud:friends', () => social.friends())

  handle('cloud:sharesFor', (_e, type: string, rid: string) => social.sharesFor(oneOf(type, ['module', 'note', 'plans'] as const), id(rid)))
  handle('cloud:share', (_e, type: string, rid: string, u: string, perm: string) =>
    social.share(oneOf(type, ['module', 'note', 'plans'] as const), id(rid), id(u), oneOf(perm, ['view', 'edit'] as const))
  )
  handle('cloud:unshare', (_e, sid: string) => social.unshare(id(sid)))
  handle('cloud:sharedWithMe', () => social.sharedWithMe())
}

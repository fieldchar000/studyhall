// UI side of cloud features: live account/sync status and "something changed" events.

import { useSyncExternalStore } from 'react'
import type { CloudStatus } from '@shared/cloud'
import { api, notifyChanged } from './data'

let status: CloudStatus | null = null
const listeners = new Set<() => void>()
const set = (s: CloudStatus): void => {
  status = s
  listeners.forEach((l) => l())
}
void api.cloud.status().then(set)
api.cloud.onStatus(set)

/** Live updates from the cloud: reload anything listening to "cloud:<table>". */
api.cloud.onEvent((table) => notifyChanged(`cloud:${table}`))

export function useCloud(): CloudStatus | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status
  )
}

export const timeAgo = (iso: string | null): string => {
  if (!iso) return 'never'
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString()
}

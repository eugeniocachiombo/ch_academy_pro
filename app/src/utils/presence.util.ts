import type { StudentPresence } from '@/stores/student-presence.store'
import type { StudentPresenceList } from '@/stores/student-presence-list.store'

export interface Count {
  total: number
  ok: number
}

export type PresenceMap = Record<number, Record<number, Count>>

export function rate(c?: Count): number | null {
  if (!c || c.total <= 0) return null
  return Number(((c.ok / c.total) * 100).toFixed(1))
}

export function countPresence(
  presences: StudentPresence[],
  lists: StudentPresenceList[],
  groupId: number
): PresenceMap {
  const byId = new Map<number, StudentPresence>()
  for (const p of presences) {
    if (p && Number(p.groupconfig_id) === groupId) byId.set(Number(p.id), p)
  }

  const map: PresenceMap = {}
  for (const l of lists) {
    const p = byId.get(Number(l?.student_presence_id))
    if (!p) continue

    const sid = Number(l.student_id)
    const pid = Number(p.periodstudy_id || 0)
    const keys = pid ? [0, pid] : [0]
    const row = map[sid] || (map[sid] = {})

    for (const k of keys) {
      const c = row[k] || (row[k] = { total: 0, ok: 0 })
      c.total++
      if (l.status !== 'ABSENT') c.ok++
    }
  }
  return map
}

export function mix(
  average: number | null,
  presence: number | null,
  weight: number,
  max: number
): number | null {
  if (average === null) return null
  if (presence === null || weight <= 0) return average
  const p = (presence / 100) * max
  return Number((average * (1 - weight) + p * weight).toFixed(2))
}
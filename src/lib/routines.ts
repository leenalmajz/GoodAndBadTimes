import { useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import { dayOf, offsetMsOf } from '../../convex/days'
import { EVENING_ENDS_MS, type RoutineKind, type RoutineStep } from '../../convex/routineSteps'
import { tzOffset } from './tzOffset'
import { useNow } from './useNow'

export type Routines = NonNullable<FunctionReturnType<typeof api.routines.now>>
export type RoutineStatus = Routines['morning']

export const ROUTINE_NAMES: Record<RoutineKind, string> = { morning: 'Morning routine', evening: 'Evening routine' }

/** Both routines right now. Asked again when a new morning (0:00) or evening (5:00) begins, for an app left open. */
export function useRoutines(): Routines | null | undefined {
  const now = useNow()
  const offset = tzOffset()
  const offsetMs = offsetMsOf(offset)
  const stamp = dayOf(now, offsetMs) + dayOf(now - EVENING_ENDS_MS, offsetMs)
  return useQuery(api.routines.now, { tzOffset: offset, stamp })
}

/** Which routine fits now: the morning from 5:00 to 14:00, then an unfinished one until the evening's time. */
export function currentKind(routines: Routines, now: number): RoutineKind {
  const date = new Date(now)
  const minute = date.getHours() * 60 + date.getMinutes()
  if (minute >= 5 * 60 && minute < 14 * 60) return 'morning'
  const { run } = routines.morning
  if (run && !run.finished && minute >= 14 * 60 && minute < routines.evening.minute) return 'morning'
  return 'evening'
}

/** "5 steps · about 7 min" */
export function stepsText(steps: RoutineStep[]) {
  const minutes = steps.reduce((sum, s) => sum + (s.minutes ?? 0), 0)
  return `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}${minutes > 0 ? ` · about ${minutes} min` : ''}`
}

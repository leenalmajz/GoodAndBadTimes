import { dayOf, offsetMsOf } from '../../convex/days'
import { tzOffset } from './tzOffset'
import { useNow } from './useNow'

/**
 * Arguments for a query about "today". The day itself is only there so the query is asked again after midnight,
 * when the app was left open: the server works out the day on its own.
 */
export function useToday() {
  const now = useNow()
  const offset = tzOffset()
  return { tzOffset: offset, day: dayOf(now, offsetMsOf(offset)) }
}

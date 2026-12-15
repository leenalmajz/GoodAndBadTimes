/**
 * "A day" in the user's own time zone, as whole days since 1970. The app sends its
 * Date.getTimezoneOffset() (minutes; UTC = local + offset), the same way check-ins do.
 */
export const DAY_MS = 24 * 60 * 60 * 1000

/** The offset in ms, kept within real time zones (±14 h). */
export function offsetMsOf(tzOffset: number | undefined): number {
  const minutes = tzOffset !== undefined && Number.isFinite(tzOffset) ? tzOffset : 0
  return Math.max(-840, Math.min(840, minutes)) * 60 * 1000
}

/** The local day a moment falls on. */
export function dayOf(t: number, offsetMs: number): number {
  return Math.floor((t - offsetMs) / DAY_MS)
}

/** The moment a local day starts. */
export function dayStart(day: number, offsetMs: number): number {
  return day * DAY_MS + offsetMs
}

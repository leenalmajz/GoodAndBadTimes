/** The New Year 2027 postcard event: its dates and year, used by the app and the server. */
export const NEW_YEAR = {
  design: 'new-year-2027',
  year: 2027,
  /** The last local day someone can be invited to send, or can pick the design (YYYY-MM-DD). */
  lastDay: '2027-01-05',
  /** The invitation notification: from this local hour, again every so many days until they've sent a postcard. */
  pushHour: 10,
  pushEveryDays: 3,
} as const

/** West of every time zone (UTC-12), so nobody's last evening is cut off, plus an hour for slow sends. */
const LATEST_END = Date.parse(`${NEW_YEAR.lastDay}T00:00:00Z`) + (24 + 12 + 1) * 60 * 60 * 1000

/** For the server: whether it can still be January 5 somewhere. */
export const newYearSendable = (now: number) => now < LATEST_END

/** The local date (YYYY-MM-DD) on a device `tzOffset` minutes behind UTC (Date.getTimezoneOffset()). */
export function localDate(now: number, tzOffset: number): string {
  const minutes = Number.isFinite(tzOffset) ? Math.max(-840, Math.min(840, tzOffset)) : 0
  return new Date(now - minutes * 60 * 1000).toISOString().slice(0, 10)
}

/** Whether the event is still on for someone, by their own calendar. */
export const newYearOn = (now: number, tzOffset: number) => localDate(now, tzOffset) <= NEW_YEAR.lastDay

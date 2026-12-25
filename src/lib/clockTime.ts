/** Shown Monday first; stored Sunday first (JS getDay order). */
export const WEEKDAYS = [
  { index: 1, name: 'Monday' },
  { index: 2, name: 'Tuesday' },
  { index: 3, name: 'Wednesday' },
  { index: 4, name: 'Thursday' },
  { index: 5, name: 'Friday' },
  { index: 6, name: 'Saturday' },
  { index: 0, name: 'Sunday' },
]

/** 450 → "07:30" */
export function minuteToTime(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

/** "07:32" → 450 (rounded to 5 minutes, the steps the timed notifications run in). */
export function timeToMinute(value: string): number | null {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return (h * 60 + Math.round(m / 5) * 5) % (24 * 60)
}

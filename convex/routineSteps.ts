/** Morning and evening routines: what a step is, and the lists everyone starts with. */
export type RoutineKind = 'morning' | 'evening'
export type RoutineLink = 'breathing' | 'checkin' | 'journal' | 'goals'
export type RoutineStep = {
  id: string
  emoji: string
  name: string
  /** Missing = no timer. */
  minutes?: number
  /** Stays in the short version for hard days. */
  tiny: boolean
  /** Opens this part of the app. */
  link?: RoutineLink
}

export const MAX_STEPS = 20
export const MAX_STEP_NAME = 60
export const MAX_STEP_MINUTES = 120

/** When an evening routine can start (minutes after midnight). */
export const EVENING_EARLIEST = 15 * 60
export const EVENING_LATEST = 23 * 60 + 55
export const DEFAULT_EVENING = 21 * 60 + 30

/** An evening lasts until 5:00 the next morning, so one that runs past midnight still counts for its own day. */
export const EVENING_ENDS_MS = 5 * 60 * 60 * 1000

export const DEFAULT_STEPS: Record<RoutineKind, RoutineStep[]> = {
  morning: [
    { id: 'water', emoji: '💧', name: 'Drink water', minutes: 1, tiny: true },
    { id: 'face', emoji: '🫧', name: 'Wash face', minutes: 3, tiny: true },
    { id: 'breathing', emoji: '🌬️', name: 'Breathing', minutes: 3, tiny: false, link: 'breathing' },
    { id: 'checkin', emoji: '💜', name: 'Mood check-in', tiny: false, link: 'checkin' },
    { id: 'goals', emoji: '🌽', name: "Pick today's goals", tiny: false, link: 'goals' },
  ],
  evening: [
    { id: 'checkin', emoji: '🌙', name: 'Evening check-in', tiny: true, link: 'checkin' },
    { id: 'journal', emoji: '📖', name: 'Journal', tiny: false, link: 'journal' },
    { id: 'goals', emoji: '🌽', name: 'Pick a goal for tomorrow', tiny: false, link: 'goals' },
    { id: 'teeth', emoji: '🪥', name: 'Brush teeth', minutes: 3, tiny: true },
    { id: 'phone', emoji: '📵', name: 'Put phone away', tiny: false },
  ],
}

import { type Infer, v } from 'convex/values'

export const studyMode = v.union(v.literal('focus'), v.literal('short'), v.literal('long'))
export const studyRoom = v.union(v.literal('library'), v.literal('cafe'))
/** The lengths (minutes), rounds before a long break, and whether the next round starts by itself. */
export const studyPlan = v.object({
  focus: v.number(),
  short: v.number(),
  long: v.number(),
  rounds: v.number(),
  autoStart: v.boolean(),
})
export type StudyMode = Infer<typeof studyMode>
export type StudyPlan = Infer<typeof studyPlan>

/** Seats are numbered two to a table (src/components/study/seats.ts), so this is the one next to a seat. */
export const nextSeat = (seat: number) => seat ^ 1
export const isSeat = (seat: number) => Number.isInteger(seat) && seat >= 0 && seat < 8

/** The full length of a part, in seconds. */
export const lengthOf = (plan: StudyPlan, mode: StudyMode) => plan[mode] * 60

/** What comes after a part: a break after focus (a long one after the last round), then the next round. */
export function nextPart({ mode, round }: { mode: StudyMode; round: number }, plan: StudyPlan) {
  if (mode === 'focus') return { mode: round % plan.rounds === 0 ? ('long' as const) : ('short' as const), round }
  return { mode: 'focus' as const, round: mode === 'long' ? 1 : round + 1 }
}

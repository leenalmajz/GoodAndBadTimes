import { v } from 'convex/values'

export const routineKind = v.union(v.literal('morning'), v.literal('evening'))

/** One step (see RoutineStep in routineSteps.ts). */
export const routineStep = v.object({
  id: v.string(),
  emoji: v.string(),
  name: v.string(),
  minutes: v.optional(v.number()),
  tiny: v.boolean(),
  link: v.optional(v.union(v.literal('breathing'), v.literal('checkin'), v.literal('journal'), v.literal('goals'))),
})

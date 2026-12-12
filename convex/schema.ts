import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

// Tables get added feature by feature (mood logs, buddy pairs, SOS alerts, ...).
export default defineSchema({
  moodLogs: defineTable({
    score: v.number(), // 0 (worst) – 100 (best)
    emotions: v.array(v.string()),
    note: v.optional(v.string()),
  }),
})

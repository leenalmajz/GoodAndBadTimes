import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  // Usernames and passkeys live in the Convex Auth components, not here.
  users: defineTable({}),

  moodLogs: defineTable({
    userId: v.id('users'),
    score: v.number(), // 0 (worst) – 100 (best)
    emotions: v.array(v.string()),
    note: v.optional(v.string()),
  }).index('by_user', ['userId']),
})

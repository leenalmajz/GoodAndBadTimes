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

  // ownerId asked buddyId to support them. Alerts from ownerId go to buddyId.
  buddyLinks: defineTable({
    ownerId: v.id('users'),
    buddyId: v.id('users'),
    status: v.union(v.literal('pending'), v.literal('accepted')),
  })
    .index('by_owner', ['ownerId'])
    .index('by_buddy', ['buddyId'])
    .index('by_owner_and_buddy', ['ownerId', 'buddyId']),

  // A held-down corn. While active, accepted buddies can see the owner's recent logs.
  sosAlerts: defineTable({
    userId: v.id('users'),
    status: v.union(v.literal('active'), v.literal('ended')),
    expiresAt: v.number(),
    lastSentAt: v.number(),
    acknowledgedBy: v.optional(v.id('users')),
    acknowledgedAt: v.optional(v.number()),
    delivery: v.optional(
      v.object({
        at: v.number(),
        devicesNotified: v.number(),
        failures: v.number(),
        buddiesWithoutDevices: v.array(v.string()),
        error: v.optional(v.string()),
      }),
    ),
  }).index('by_user_and_status', ['userId', 'status']),

  // Funny videos anyone can share; everyone sees them in the feed.
  funnyVideos: defineTable({
    youtubeId: v.string(),
    title: v.string(),
    addedBy: v.id('users'),
  })
    .index('by_youtube_id', ['youtubeId'])
    .index('by_added_by', ['addedBy']),

  // "Not funny anymore": hidden for this user only.
  hiddenVideos: defineTable({
    userId: v.id('users'),
    videoId: v.id('funnyVideos'),
  }).index('by_user_and_video', ['userId', 'videoId']),

  pushSubscriptions: defineTable({
    userId: v.id('users'),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  })
    .index('by_user', ['userId'])
    .index('by_endpoint', ['endpoint']),
})

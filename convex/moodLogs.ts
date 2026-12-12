import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { getAuthUserId } from '@convex-dev/auth/server'

const MAX_EMOTIONS = 30
const MAX_EMOTION_LENGTH = 40
const MAX_NOTE_LENGTH = 2000

const moodLogValidator = v.object({
  _id: v.id('moodLogs'),
  _creationTime: v.number(),
  userId: v.id('users'),
  score: v.number(),
  emotions: v.array(v.string()),
  note: v.optional(v.string()),
})

/** Save a check-in for the signed-in user. */
export const log = mutation({
  args: {
    score: v.number(),
    emotions: v.array(v.string()),
    note: v.optional(v.string()),
  },
  returns: v.id('moodLogs'),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')

    if (!Number.isFinite(args.score) || args.score < 0 || args.score > 100) {
      throw new Error('Score must be between 0 and 100')
    }
    const emotions = [...new Set(args.emotions.map((e) => e.trim()).filter(Boolean))]
    if (emotions.length > MAX_EMOTIONS || emotions.some((e) => e.length > MAX_EMOTION_LENGTH)) {
      throw new Error('Too many or too long emotions')
    }
    const note = args.note?.trim()
    if (note && note.length > MAX_NOTE_LENGTH) throw new Error('Note is too long')

    return await ctx.db.insert('moodLogs', {
      userId,
      score: Math.round(args.score),
      emotions,
      note: note || undefined,
    })
  },
})

/** The signed-in user's most recent check-ins, newest first. */
export const mine = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(moodLogValidator),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return []
    const limit = Math.min(Math.max(args.limit ?? 5, 1), 50)
    return await ctx.db
      .query('moodLogs')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .order('desc')
      .take(limit)
  },
})

import { v } from 'convex/values'
import { components, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, internalMutation, mutation } from './_generated/server'
import { deleteFile, requireUser } from './lib'

/** About how many rows are deleted per run, well inside a mutation's limits. */
const BATCH = 200
/** Another device can stay signed in for a little while: look once more for anything it saved. */
const SECOND_LOOK_MS = 24 * 60 * 60 * 1000

/**
 * Delete my account. Signing in stops working right away; everything else is deleted in the background,
 * so it finishes even when the app is closed. What I sent stays with the buddies who got it, from "Someone".
 */
export const deleteMine = mutation({
  args: {
    /** My username, typed to confirm. */
    username: v.string(),
  },
  returns: v.union(v.object({ ok: v.literal(true) }), v.object({ ok: v.literal(false) })),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId: me })
    if (username !== null && args.username.trim().toLowerCase() !== username.toLowerCase())
      return { ok: false as const }

    // Buddies stop seeing an alert, and stop being linked, at once.
    const alerts = await ctx.db
      .query('sosAlerts')
      .withIndex('by_user_and_status', (q) => q.eq('userId', me).eq('status', 'active'))
      .take(20)
    for (const a of alerts) await ctx.db.patch('sosAlerts', a._id, { status: 'ended' })
    await deleteLinks(ctx, me)
    await deletePushSubscriptions(ctx, me)

    const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId: me })
    await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: sessions.map((s) => s.sessionId) })
    await ctx.runMutation(components.authPasskey.registration.deleteUser, { userId: me })
    await ctx.runMutation(components.authUsername.public.deleteUsername, { userId: me })
    if (await ctx.db.get('users', me)) await ctx.db.delete('users', me)

    await ctx.scheduler.runAfter(0, internal.account.purge, { userId: me })
    await ctx.scheduler.runAfter(SECOND_LOOK_MS, internal.account.purge, { userId: me })
    return { ok: true as const }
  },
})

/** Each deletes up to BATCH of someone's rows from one table, with their files, and says how many. */
type Step = (ctx: MutationCtx, userId: Id<'users'>) => Promise<number>

const deleteLinks: Step = async (ctx, userId) => {
  const mine = await ctx.db
    .query('buddyLinks')
    .withIndex('by_owner', (q) => q.eq('ownerId', userId))
    .take(BATCH)
  const theirs = await ctx.db
    .query('buddyLinks')
    .withIndex('by_buddy', (q) => q.eq('buddyId', userId))
    .take(BATCH)
  for (const l of [...mine, ...theirs]) await ctx.db.delete('buddyLinks', l._id)
  return mine.length + theirs.length
}

const deletePushSubscriptions: Step = async (ctx, userId) => {
  const rows = await ctx.db
    .query('pushSubscriptions')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .take(BATCH)
  for (const r of rows) await ctx.db.delete('pushSubscriptions', r._id)
  return rows.length
}

/** Everything that belongs to one person. A new table with a userId needs a line here. */
const STEPS: Step[] = [
  deleteLinks,
  deletePushSubscriptions,
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('journalEntries')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) {
      if (r.drawingId) await deleteFile(ctx, r.drawingId)
      if (r.photoId) await deleteFile(ctx, r.photoId)
      await ctx.db.delete('journalEntries', r._id)
    }
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('locks')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('locks', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('moodLogs')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('moodLogs', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', userId))
      .take(BATCH)
    for (const r of rows) {
      if (r.drawingId) await deleteFile(ctx, r.drawingId)
      await ctx.db.delete('postcards', r._id)
    }
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('videoMessages')
      .withIndex('by_to', (q) => q.eq('toId', userId))
      .take(BATCH)
    for (const r of rows) {
      await deleteFile(ctx, r.videoId)
      await ctx.db.delete('videoMessages', r._id)
    }
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('gifts')
      .withIndex('by_to', (q) => q.eq('toId', userId))
      .take(BATCH)
    for (const r of rows) {
      await deleteFile(ctx, r.fileId)
      await ctx.db.delete('gifts', r._id)
    }
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('songs')
      .withIndex('by_to', (q) => q.eq('toId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('songs', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('hugs')
      .withIndex('by_to_and_seen', (q) => q.eq('toId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('hugs', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const ideas = await ctx.db
      .query('ideas')
      .withIndex('by_author', (q) => q.eq('authorId', userId))
      .take(20)
    for (const idea of ideas) {
      const messages = await ctx.db
        .query('ideaMessages')
        .withIndex('by_idea', (q) => q.eq('ideaId', idea._id))
        .take(BATCH)
      for (const m of messages) await ctx.db.delete('ideaMessages', m._id)
      if (messages.length < BATCH) await ctx.db.delete('ideas', idea._id)
    }
    return ideas.length
  },
  async (ctx, userId) => {
    const days = await ctx.db
      .query('wakeDays')
      .withIndex('by_user_and_date', (q) => q.eq('userId', userId))
      .take(50)
    for (const d of days) {
      const nudges = await ctx.db
        .query('wakeNudges')
        .withIndex('by_wake_day', (q) => q.eq('wakeDayId', d._id))
        .take(BATCH)
      for (const n of nudges) await ctx.db.delete('wakeNudges', n._id)
      if (nudges.length < BATCH) await ctx.db.delete('wakeDays', d._id)
    }
    return days.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('goals')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('goals', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('weeklyGoals')
      .withIndex('by_user_and_week', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('weeklyGoals', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('studyTables')
      .withIndex('by_host_and_status', (q) => q.eq('hostId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('studyTables', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('studyTables')
      .withIndex('by_guest_and_status', (q) => q.eq('guestId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('studyTables', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('dayResults')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('dayResults', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('boardSteps', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('kernelLedger')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('kernelLedger', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('groundingRatings')
      .withIndex('by_user_and_situation', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('groundingRatings', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('watchedVideos')
      .withIndex('by_user_and_video', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('watchedVideos', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('hiddenVideos')
      .withIndex('by_user_and_video', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('hiddenVideos', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('sosAlerts')
      .withIndex('by_user_and_status', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('sosAlerts', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('badDayAlerts')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('badDayAlerts', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('routineRuns')
      .withIndex('by_user_and_kind_and_day', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('routineRuns', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('routines')
      .withIndex('by_user_and_kind', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('routines', r._id)
    return rows.length
  },
  async (ctx, userId) => {
    const rows = await ctx.db
      .query('newYearInvites')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .take(BATCH)
    for (const r of rows) await ctx.db.delete('newYearInvites', r._id)
    return rows.length
  },
]

/** Delete a removed account's data, a batch at a time, until nothing is left. Safe to run again. */
export const purge = internalMutation({
  args: { userId: v.id('users') },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    // Only ever for an account that has already been deleted.
    if (await ctx.db.get('users', userId)) throw new Error('This account still exists')
    let deleted = 0
    for (const step of STEPS) {
      deleted += await step(ctx, userId)
      if (deleted >= BATCH) {
        await ctx.scheduler.runAfter(0, internal.account.purge, { userId })
        return null
      }
    }
    // Ideas and mornings go in smaller groups: look again until a run finds nothing.
    if (deleted > 0) await ctx.scheduler.runAfter(0, internal.account.purge, { userId })
    return null
  },
})

import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, mutation, query } from './_generated/server'
import { getAuthUserId } from '@convex-dev/auth/server'
import { maybeStep } from './board'
import { award } from './kernels'
import { dayOf, offsetMsOf } from './days'
import { lowAlertContacts, usernameOf } from './lib'

const MAX_EMOTIONS = 30
const MAX_EMOTION_LENGTH = 40
const MAX_NOTE_LENGTH = 2000

const DAY_MS = 24 * 60 * 60 * 1000
/** A day whose check-ins average this or lower counts as a hard day ("Not doing well" or lower). */
const HARD_DAY_AT_OR_BELOW = 30
/** This many hard days in a row, ending today, quietly lets emergency buddies know. */
const HARD_DAYS_IN_A_ROW = 3
/** At most one heads-up in this window. */
const HARD_DAYS_ALERT_GAP_MS = 3 * DAY_MS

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
    /** The device's Date.getTimezoneOffset(), so "a day" is the user's own day. */
    tzOffset: v.optional(v.number()),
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

    const id = await ctx.db.insert('moodLogs', {
      userId,
      score: Math.round(args.score),
      emotions,
      note: note || undefined,
    })
    await maybeAlertHardDays(ctx, userId, args.tzOffset ?? 0)
    // A low check-in makes one ticked goal enough, which can move the character forward now.
    const offsetMs = offsetMsOf(args.tzOffset)
    const day = dayOf(Date.now(), offsetMs)
    await maybeStep(ctx, userId, day, offsetMs)
    // Checking in is one of the day's three kernels.
    await award(ctx, userId, { key: `checkin:${day}`, reason: 'checkin', amount: 1, day })
    return id
  },
})

/**
 * After several hard days in a row, send the user's emergency buddies a gentle push.
 * The user isn't told in the app: they agreed to this when giving emergency rights.
 */
async function maybeAlertHardDays(ctx: MutationCtx, userId: Id<'users'>, tzOffset: number) {
  const offsetMs = Math.max(-840, Math.min(840, Number.isFinite(tzOffset) ? tzOffset : 0)) * 60 * 1000
  const now = Date.now()
  const dayOf = (t: number) => Math.floor((t - offsetMs) / DAY_MS)
  const today = dayOf(now)
  const since = (today - HARD_DAYS_IN_A_ROW + 1) * DAY_MS + offsetMs

  const logs = await ctx.db
    .query('moodLogs')
    .withIndex('by_user', (q) => q.eq('userId', userId).gte('_creationTime', since))
    .take(200)
  const days = new Map<number, number[]>()
  for (const l of logs) {
    const d = dayOf(l._creationTime)
    days.set(d, [...(days.get(d) ?? []), l.score])
  }
  for (let d = today - HARD_DAYS_IN_A_ROW + 1; d <= today; d++) {
    const scores = days.get(d)
    if (!scores || scores.reduce((a, b) => a + b, 0) / scores.length > HARD_DAY_AT_OR_BELOW) return
  }

  const last = await ctx.db
    .query('badDayAlerts')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique()
  if (last && now - last.sentAt < HARD_DAYS_ALERT_GAP_MS) return

  const contacts = await lowAlertContacts(ctx, userId)
  if (contacts.length === 0) return
  if (last) await ctx.db.patch('badDayAlerts', last._id, { sentAt: now })
  else await ctx.db.insert('badDayAlerts', { userId, sentAt: now })

  const name = await usernameOf(ctx, userId)
  for (const buddyId of contacts) {
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
      userId: buddyId,
      title: `💜 ${name} has had a few hard days`,
      body: 'Maybe check in with them, or send a hug?',
      tag: `hard-days-${userId}`,
    })
  }
}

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

/** My check-ins since a time (for the mood chart and its list), oldest first. Not the private notes. */
export const since = query({
  args: { since: v.number() },
  returns: v.array(
    v.object({ _id: v.id('moodLogs'), at: v.number(), score: v.number(), emotions: v.array(v.string()) }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return []
    const logs = await ctx.db
      .query('moodLogs')
      .withIndex('by_user', (q) => q.eq('userId', userId).gte('_creationTime', args.since))
      .take(1000)
    return logs.map((l) => ({ _id: l._id, at: l._creationTime, score: l.score, emotions: l.emotions }))
  },
})

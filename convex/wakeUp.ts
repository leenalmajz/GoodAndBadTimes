import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { type QueryCtx, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { characterOf, linksOf, usernameOf } from './lib'

const MINUTE = 60 * 1000
/** A morning counts as "today" for this long after it was asked. */
const MORNING_MS = 18 * 60 * MINUTE
/** Buddies see the pop-up this long after the wake time, if there's still no "yes"... */
export const BUDDY_DELAY_MS = 30 * MINUTE
/** ...until this long after it. */
const BUDDY_WINDOW_MS = 6 * 60 * MINUTE
/** "Not yet" asks again after this. */
const ASK_AGAIN_MS = 15 * MINUTE
/** One nudge per buddy in this window. */
const NUDGE_GAP_MS = 10 * MINUTE

const answerValidator = v.union(v.literal('on_time'), v.literal('late'), v.literal('not_yet'))

/** Someone's most recent morning, if it is still today (asked within the last 18 hours). */
async function currentMorning(ctx: QueryCtx, userId: Id<'users'>): Promise<Doc<'wakeDays'> | null> {
  const latest = await ctx.db
    .query('wakeDays')
    .withIndex('by_user_and_date', (q) => q.eq('userId', userId))
    .order('desc')
    .first()
  return latest && Date.now() - latest.askedAt < MORNING_MS ? latest : null
}

const isUp = (m: Doc<'wakeDays'>) => m.answer === 'on_time' || m.answer === 'late'

/** Turn the wake-up time on (minutes after local midnight) or off (null). */
export const setWakeTime = mutation({
  args: { minute: v.union(v.number(), v.null()), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    if (args.minute !== null && (!Number.isInteger(args.minute) || args.minute < 0 || args.minute >= 24 * 60)) {
      throw new Error('Pick a time of day')
    }
    await ctx.db.patch('users', userId, { wakeMinute: args.minute ?? undefined, timeZone: args.timeZone })
    return null
  },
})

/** My morning: asked and not answered yet (or "Not yet"), with who nudged me. Null when there's nothing to ask. */
export const myMorning = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id('wakeDays'),
      answer: v.union(answerValidator, v.null()),
      remindAt: v.union(v.number(), v.null()),
      nudgedBy: v.array(v.string()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const morning = await currentMorning(ctx, userId)
    if (!morning || isUp(morning)) return null
    const nudges = await ctx.db
      .query('wakeNudges')
      .withIndex('by_wake_day', (q) => q.eq('wakeDayId', morning._id))
      .take(50)
    const names = await Promise.all([...new Set(nudges.map((n) => n.fromId))].map((id) => usernameOf(ctx, id)))
    return { _id: morning._id, answer: morning.answer ?? null, remindAt: morning.remindAt ?? null, nudgedBy: names }
  },
})

/** Answer "Did you wake up?". "Not yet" asks again in 15 minutes. */
export const answer = mutation({
  args: { wakeDayId: v.id('wakeDays'), answer: answerValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const morning = await ctx.db.get('wakeDays', args.wakeDayId)
    if (!morning || morning.userId !== userId) throw new Error('Not found')
    const now = Date.now()
    await ctx.db.patch('wakeDays', morning._id, {
      answer: args.answer,
      answeredAt: now,
      remindAt: args.answer === 'not_yet' ? now + ASK_AGAIN_MS : undefined,
    })
    return null
  },
})

/**
 * Buddies doing wake-up time together with me (we both have one set) who haven't said they're up.
 * The app shows each one from `showAt` (30 minutes after their wake time).
 */
export const sleepyBuddies = query({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      wakeDayId: v.id('wakeDays'),
      name: v.string(),
      character: v.number(),
      showAt: v.number(),
      lastNudgeAt: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const me = await getAuthUserId(ctx)
    if (me === null) return []
    const myself = await ctx.db.get('users', me)
    if (myself?.wakeMinute === undefined) return []
    const links = await linksOf(ctx, me)
    const out = []
    for (const link of links) {
      if (link.status !== 'accepted') continue
      const other = link.ownerId === me ? link.buddyId : link.ownerId
      const buddy = await ctx.db.get('users', other)
      if (buddy?.wakeMinute === undefined) continue
      const morning = await currentMorning(ctx, other)
      if (!morning || isUp(morning) || Date.now() - morning.askedAt > BUDDY_WINDOW_MS) continue
      const lastNudge = await ctx.db
        .query('wakeNudges')
        .withIndex('by_wake_day_and_from', (q) => q.eq('wakeDayId', morning._id).eq('fromId', me))
        .order('desc')
        .first()
      out.push({
        userId: other,
        wakeDayId: morning._id,
        name: await usernameOf(ctx, other),
        character: await characterOf(ctx, other),
        showAt: morning.askedAt + BUDDY_DELAY_MS,
        lastNudgeAt: lastNudge?._creationTime ?? null,
      })
    }
    return out
  },
})

/** Nudge a buddy who hasn't woken up: a notification on their phone. */
export const nudge = mutation({
  args: { wakeDayId: v.id('wakeDays') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await getAuthUserId(ctx)
    if (me === null) throw new Error('Not signed in')
    const morning = await ctx.db.get('wakeDays', args.wakeDayId)
    if (!morning || isUp(morning) || Date.now() - morning.askedAt > BUDDY_WINDOW_MS) throw new Error("They're already up")
    const links = await linksOf(ctx, me)
    const linked = links.some(
      (l) => l.status === 'accepted' && (l.ownerId === morning.userId || l.buddyId === morning.userId),
    )
    if (!linked || morning.userId === me) throw new Error('Not your buddy')
    const last = await ctx.db
      .query('wakeNudges')
      .withIndex('by_wake_day_and_from', (q) => q.eq('wakeDayId', morning._id).eq('fromId', me))
      .order('desc')
      .first()
    if (last && Date.now() - last._creationTime < NUDGE_GAP_MS) throw new Error('You nudged them just now')
    await ctx.db.insert('wakeNudges', { wakeDayId: morning._id, fromId: me, toId: morning.userId })
    const name = await usernameOf(ctx, me)
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
      userId: morning.userId,
      title: `⏰ ${name} is nudging you`,
      body: 'Time to wake up! Tap to say good morning 💜',
      tag: `wake-nudge-${me}`,
      url: '/wake-up',
    })
    return null
  },
})

/** Everyone with a wake-up time: their time zone, wake minute and the date of their latest morning. */
export const wakeTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      timeZone: v.union(v.string(), v.null()),
      wakeMinute: v.number(),
      lastDate: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const users = await ctx.db
      .query('users')
      .withIndex('by_wake_minute', (q) => q.gte('wakeMinute', 0))
      .take(1000)
    return await Promise.all(
      users.map(async (u) => {
        const latest = await ctx.db
          .query('wakeDays')
          .withIndex('by_user_and_date', (q) => q.eq('userId', u._id))
          .order('desc')
          .first()
        return { userId: u._id, timeZone: u.timeZone ?? null, wakeMinute: u.wakeMinute ?? 0, lastDate: latest?.date ?? null }
      }),
    )
  },
})

/** Start a morning (once per local date). Returns whether it was new, so the question is sent once. */
export const startMorning = internalMutation({
  args: { userId: v.id('users'), date: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('wakeDays')
      .withIndex('by_user_and_date', (q) => q.eq('userId', args.userId).eq('date', args.date))
      .first()
    if (existing) return false
    await ctx.db.insert('wakeDays', { userId: args.userId, date: args.date, askedAt: Date.now() })
    return true
  },
})

/** Mornings whose "Not yet" is due to be asked again. Clears them so each is asked once. */
export const takeDueReminders = internalMutation({
  args: {},
  returns: v.array(v.id('users')),
  handler: async (ctx) => {
    const due = await ctx.db
      .query('wakeDays')
      .withIndex('by_remind_at', (q) => q.gt('remindAt', 0).lte('remindAt', Date.now()))
      .take(200)
    for (const m of due) await ctx.db.patch('wakeDays', m._id, { remindAt: undefined })
    return due.map((m) => m.userId)
  },
})

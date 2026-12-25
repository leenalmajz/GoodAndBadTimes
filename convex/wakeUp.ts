import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { type QueryCtx, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { dayOfDate } from './days'
import { award } from './kernels'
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
/** No answer: remind them this long after the question... */
const NAG_AFTER_MS = 10 * MINUTE
/** ...then this often... */
const NAG_EVERY_MS = 5 * MINUTE
/** ...for an hour. */
const NAG_UNTIL_MS = NAG_AFTER_MS + 60 * MINUTE
/** The check runs every 5 minutes, sometimes a few seconds early: close enough counts. */
const EARLY_MS = MINUTE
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

/** A wake-up time per weekday (Sunday first), null = none that day. */
export type WakeTimes = (number | null)[]
/** What a new schedule starts as: 7:30 every day. */
export const DEFAULT_WAKE_TIMES: WakeTimes = [450, 450, 450, 450, 450, 450, 450]

/** Someone's wake-up times while switched on, else null. Reads the older one-time-for-every-day field too. */
export function wakeTimesOf(user: Doc<'users'> | null): WakeTimes | null {
  if (!user) return null
  if (user.wakeTimes) return user.wakeUpOn && user.wakeTimes.some((t) => t !== null) ? user.wakeTimes : null
  return user.wakeMinute !== undefined ? Array<number>(7).fill(user.wakeMinute) : null
}

/** My wake-up settings for the Corn Path: on or off, and the times (kept while off). */
export const mySchedule = query({
  args: {},
  returns: v.union(v.null(), v.object({ on: v.boolean(), times: v.array(v.union(v.number(), v.null())), timeZone: v.union(v.string(), v.null()) })),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const user = await ctx.db.get('users', userId)
    const active = wakeTimesOf(user)
    return {
      on: active !== null,
      times: active ?? user?.wakeTimes ?? DEFAULT_WAKE_TIMES,
      timeZone: user?.timeZone ?? null,
    }
  },
})

/** Save my wake-up times (one per weekday, Sunday first; null = none that day) and switch them on or off. */
export const setSchedule = mutation({
  args: { on: v.boolean(), times: v.array(v.union(v.number(), v.null())), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    if (args.times.length !== 7) throw new Error('One time per day of the week')
    for (const t of args.times) {
      if (t !== null && (!Number.isInteger(t) || t < 0 || t >= 24 * 60)) throw new Error('Pick a time of day')
    }
    const on = args.on && args.times.some((t) => t !== null)
    await ctx.db.patch('users', userId, {
      wakeTimes: args.times,
      wakeUpOn: on || undefined,
      wakeMinute: undefined,
      timeZone: args.timeZone,
    })
    return null
  },
})

/** My latest morning while it is still today, answered or not: for the Corn Path. */
export const myToday = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ _id: v.id('wakeDays'), answer: v.union(answerValidator, v.null()), answeredAt: v.union(v.number(), v.null()) }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const morning = await currentMorning(ctx, userId)
    return morning ? { _id: morning._id, answer: morning.answer ?? null, answeredAt: morning.answeredAt ?? null } : null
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
      // "Not yet" pauses the reminders; they go on after it asks again.
      nagAt: undefined,
    })
    // Waking up on time is one of the day's three kernels.
    if (args.answer === 'on_time') {
      await award(ctx, userId, { key: `wake:${morning.date}`, reason: 'wake', amount: 1, day: dayOfDate(morning.date) })
    }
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
    if (wakeTimesOf(myself) === null) return []
    const links = await linksOf(ctx, me)
    const out = []
    for (const link of links) {
      if (link.status !== 'accepted') continue
      const other = link.ownerId === me ? link.buddyId : link.ownerId
      const buddy = await ctx.db.get('users', other)
      if (wakeTimesOf(buddy) === null) continue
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

/** Everyone with wake-up times on: their time zone, times per weekday and the date of their latest morning. */
export const wakeTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      timeZone: v.union(v.string(), v.null()),
      times: v.array(v.union(v.number(), v.null())),
      lastDate: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const on = await ctx.db
      .query('users')
      .withIndex('by_wake_up_on', (q) => q.eq('wakeUpOn', true))
      .take(1000)
    // People who set one time for every day before there was a time per weekday.
    const older = await ctx.db
      .query('users')
      .withIndex('by_wake_minute', (q) => q.gte('wakeMinute', 0))
      .take(1000)
    const users = [...on, ...older.filter((u) => !u.wakeTimes)]
    const out = []
    for (const u of users) {
      const times = wakeTimesOf(u)
      if (!times) continue
      const latest = await ctx.db
        .query('wakeDays')
        .withIndex('by_user_and_date', (q) => q.eq('userId', u._id))
        .order('desc')
        .first()
      out.push({ userId: u._id, timeZone: u.timeZone ?? null, times, lastDate: latest?.date ?? null })
    }
    return out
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
    const now = Date.now()
    await ctx.db.insert('wakeDays', { userId: args.userId, date: args.date, askedAt: now, nagAt: now + NAG_AFTER_MS })
    return true
  },
})

/** The next reminder slot after `now` for a morning (10, 15, … 70 minutes after the question), or undefined when over. */
function nextNag(askedAt: number, now: number): number | undefined {
  const steps = Math.floor((now + EARLY_MS - askedAt - NAG_AFTER_MS) / NAG_EVERY_MS) + 1
  const at = askedAt + NAG_AFTER_MS + Math.max(0, steps) * NAG_EVERY_MS
  return at <= askedAt + NAG_UNTIL_MS ? at : undefined
}

/**
 * Who to ask again now: mornings whose "Not yet" pause is over, and mornings without an answer for a while.
 * Each one is moved to its next time here, so a late or repeated run never asks twice.
 */
export const takeDueReminders = internalMutation({
  args: {},
  returns: v.array(v.object({ userId: v.id('users'), minutes: v.number() })),
  handler: async (ctx) => {
    const now = Date.now()
    const paused = await ctx.db
      .query('wakeDays')
      .withIndex('by_remind_at', (q) => q.gt('remindAt', 0).lte('remindAt', now + EARLY_MS))
      .take(200)
    const silent = await ctx.db
      .query('wakeDays')
      .withIndex('by_nag_at', (q) => q.gt('nagAt', 0).lte('nagAt', now + EARLY_MS))
      .take(200)
    const out = []
    for (const m of new Map([...paused, ...silent].map((d) => [d._id, d])).values()) {
      const off = wakeTimesOf(await ctx.db.get('users', m.userId)) === null
      const over = isUp(m) || off
      await ctx.db.patch('wakeDays', m._id, { remindAt: undefined, nagAt: over ? undefined : nextNag(m.askedAt, now) })
      // A reminder that comes far too late (the server was down) is dropped. "Not yet" is always asked again.
      const late = m.remindAt === undefined && now > m.askedAt + NAG_UNTIL_MS + NAG_EVERY_MS
      if (!over && !late) out.push({ userId: m.userId, minutes: Math.round((now - m.askedAt) / MINUTE) })
    }
    return out
  },
})

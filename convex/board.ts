import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, mutation, query } from './_generated/server'
import { giftAt, hasUnlocked, isAccessory } from './boardSquares'
import { DAY_MS, dayOf, dayStart, offsetMsOf } from './days'
import { characterOf } from './lib'

/** A check-in at this score or lower makes the whole day a hard day: then one ticked goal is enough. */
export const HARD_DAY_AT_OR_BELOW = 30
/** How many days the board's row of 🌽 and 💤 shows. */
const RECENT_DAYS = 14

/** Whether any check-in on this local day was at "Not doing well" or lower. */
export async function isHardDay(ctx: QueryCtx, userId: Id<'users'>, day: number, offsetMs: number) {
  const logs = await ctx.db
    .query('moodLogs')
    .withIndex('by_user', (q) =>
      q
        .eq('userId', userId)
        .gte('_creationTime', dayStart(day, offsetMs))
        .lt('_creationTime', dayStart(day + 1, offsetMs)),
    )
    .take(200)
  return logs.some((l) => l.score <= HARD_DAY_AT_OR_BELOW)
}

/** How many ticked goals a day needs: all of them, or one on a hard day. */
export function goalsNeeded(goalCount: number, hardDay: boolean) {
  return hardDay ? Math.min(1, goalCount) : goalCount
}

/**
 * Move the character one square forward if this day has enough goals ticked and hasn't stepped yet.
 * Called after ticking a goal and after a check-in (a low check-in can make one goal enough).
 */
export async function maybeStep(ctx: MutationCtx, userId: Id<'users'>, day: number, offsetMs: number) {
  const stepped = await ctx.db
    .query('boardSteps')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .first()
  if (stepped) return

  const goals = await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .take(20)
  if (goals.length === 0) return
  const done = goals.filter((g) => g.doneAt !== undefined).length
  // Only ask about the mood when all goals aren't done: that is when the gentler rule matters.
  const hardDay = done < goals.length && (await isHardDay(ctx, userId, day, offsetMs))
  if (done < goalsNeeded(goals.length, hardDay)) return

  const user = await ctx.db.get('users', userId)
  const square = (user?.boardSquare ?? 0) + 1
  await ctx.db.patch('users', userId, { boardSquare: square })
  await ctx.db.insert('boardSteps', { userId, day, square, hardDay })
}

const giftValidator = v.object({ id: v.string(), square: v.number(), emoji: v.string(), name: v.string() })

/** The board: where my character stands, what it wears, and the last two weeks of steps and rests. */
export const state = query({
  args: { tzOffset: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      square: v.number(),
      character: v.number(),
      accessory: v.union(v.string(), v.null()),
      steppedToday: v.boolean(),
      // Oldest first, from the day the account was made at most. wokeOnTime: answered "Yes, on time" that morning.
      recentDays: v.array(
        v.object({ day: v.number(), stepped: v.boolean(), today: v.boolean(), wokeOnTime: v.boolean() }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const user = await ctx.db.get('users', userId)
    if (!user) return null
    const offsetMs = offsetMsOf(args.tzOffset)
    const today = dayOf(Date.now(), offsetMs)
    const first = Math.max(today - RECENT_DAYS + 1, dayOf(user._creationTime, offsetMs))
    const steps = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).gte('day', first))
      .take(RECENT_DAYS + 1)
    const steppedDays = new Set(steps.map((s) => s.day))
    // Wake-up mornings are kept by local date (YYYY-MM-DD); a local day number gives the same date in UTC.
    const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)
    const mornings = await ctx.db
      .query('wakeDays')
      .withIndex('by_user_and_date', (q) => q.eq('userId', userId).gte('date', dateOf(first)))
      .take(RECENT_DAYS + 1)
    const onTime = new Set(mornings.filter((m) => m.answer === 'on_time').map((m) => m.date))
    const recentDays = []
    for (let d = first; d <= today; d++) {
      recentDays.push({ day: d, stepped: steppedDays.has(d), today: d === today, wokeOnTime: onTime.has(dateOf(d)) })
    }
    return {
      square: user.boardSquare ?? 0,
      character: await characterOf(ctx, userId),
      accessory: user.accessory ?? null,
      steppedToday: steppedDays.has(today),
      recentDays,
    }
  },
})

/** A step not shown yet (oldest first): the app plays the hop, and opens the gift if it landed on one. */
export const unseenStep = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id('boardSteps'),
      square: v.number(),
      hardDay: v.boolean(),
      gift: v.union(v.null(), giftValidator),
      character: v.number(),
      accessory: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const step = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_seen', (q) => q.eq('userId', userId).eq('seenAt', undefined))
      .first()
    if (!step) return null
    const user = await ctx.db.get('users', userId)
    return {
      _id: step._id,
      square: step.square,
      hardDay: step.hardDay,
      gift: giftAt(step.square),
      character: await characterOf(ctx, userId),
      accessory: user?.accessory ?? null,
    }
  },
})

export const markSeen = mutation({
  args: { stepId: v.id('boardSteps') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const step = await ctx.db.get('boardSteps', args.stepId)
    if (!step || step.userId !== userId) throw new Error('Step not found')
    if (step.seenAt === undefined) await ctx.db.patch('boardSteps', step._id, { seenAt: Date.now() })
    return null
  },
})

/** Wear an unlocked accessory, or none (null). */
export const wear = mutation({
  args: { accessory: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (args.accessory === null) {
      await ctx.db.patch('users', userId, { accessory: undefined })
      return null
    }
    const user = await ctx.db.get('users', userId)
    if (!isAccessory(args.accessory) || !hasUnlocked(user?.boardSquare ?? 0, args.accessory)) {
      throw new Error('Not unlocked yet')
    }
    await ctx.db.patch('users', userId, { accessory: args.accessory })
    return null
  },
})


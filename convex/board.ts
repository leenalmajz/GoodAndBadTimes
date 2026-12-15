import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, mutation, query } from './_generated/server'
import { BONUS_KERNELS, isBonusSquare } from './boardSquares'
import { dayOf, dayStart, offsetMsOf } from './days'
import { DAILY_REASONS, award, ownedOf } from './kernels'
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
  // One of the day's three kernels, and a bag of kernels on a bonus square.
  await award(ctx, userId, { key: `goals:${day}`, reason: 'goals', amount: 1, day })
  if (isBonusSquare(square)) await award(ctx, userId, { key: `bonus:${square}`, reason: 'bonus', amount: BONUS_KERNELS })
}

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
      kernels: v.number(),
      // Oldest first, from the day the account was made at most. Each day's kernels: one each for
      // doing the goals, waking up on time and checking in.
      recentDays: v.array(
        v.object({
          day: v.number(),
          today: v.boolean(),
          goals: v.boolean(),
          wake: v.boolean(),
          checkin: v.boolean(),
        }),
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
    const earned = await ctx.db
      .query('kernelLedger')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).gte('day', first))
      .take(RECENT_DAYS * DAILY_REASONS.length + 10)
    const has = (day: number, reason: string) => earned.some((k) => k.day === day && k.reason === reason)
    const recentDays = []
    for (let d = first; d <= today; d++) {
      recentDays.push({ day: d, today: d === today, goals: has(d, 'goals'), wake: has(d, 'wake'), checkin: has(d, 'checkin') })
    }
    return {
      square: user.boardSquare ?? 0,
      character: await characterOf(ctx, userId),
      accessory: user.accessory ?? null,
      steppedToday: steppedDays.has(today),
      kernels: user.kernels ?? 0,
      recentDays,
    }
  },
})

/** A step not shown yet (oldest first): the app plays the hop, and opens the bag of kernels on a bonus square. */
export const unseenStep = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id('boardSteps'),
      square: v.number(),
      hardDay: v.boolean(),
      // Kernels in the bag when it landed on a bonus square, else 0.
      bonus: v.number(),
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
      bonus: isBonusSquare(step.square) ? BONUS_KERNELS : 0,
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

/** Wear an outfit I own, or none (null). */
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
    if (!ownedOf(user).includes(args.accessory)) throw new Error("You don't have that yet")
    await ctx.db.patch('users', userId, { accessory: args.accessory })
    return null
  },
})


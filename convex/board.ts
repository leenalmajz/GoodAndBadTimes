import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, mutation, query } from './_generated/server'
import { BONUS_KERNELS, isBonusSquare } from './boardSquares'
import { dayOf, offsetMsOf } from './days'
import { award, ownedOf } from './kernels'
import { characterOf } from './lib'
import { routineKernels } from './routines'

/** How many of the latest squares the map can show a day's kernels for (one map, start to finish). */
const MAP_STEPS = 22

/** Step forward one square: once a day, the first time the Goals page is opened that day. */
export const visit = mutation({
  args: { tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const day = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    const stepped = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
      .first()
    if (stepped) return null
    const user = await ctx.db.get('users', userId)
    if (!user) return null
    const square = (user.boardSquare ?? 0) + 1
    await ctx.db.patch('users', userId, { boardSquare: square })
    await ctx.db.insert('boardSteps', { userId, day, square, hardDay: false })
    // A bag of kernels on a bonus square. (The day's own kernels come with its result: see settleDay.)
    if (isBonusSquare(square)) await award(ctx, userId, { key: `bonus:${square}`, reason: 'bonus', amount: BONUS_KERNELS })
    return null
  },
})

/** Kernels for a day's goals: 1 once three quarters of them are done. The app never shows the share. */
export function goalKernelsFor(done: number, total: number) {
  if (total === 0) return 0
  return done / total >= 0.75 ? 1 : 0
}

/** How many past days are looked at for a result not written yet (after a few days away). */
const SETTLE_DAYS = 7

/**
 * Write how a day went and give its goal kernels, once. Called when its last goal is ticked,
 * and on a later day for days that ended with goals left. A day without goals has no result.
 */
export async function settleDay(ctx: MutationCtx, userId: Id<'users'>, day: number) {
  const existing = await ctx.db
    .query('dayResults')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .first()
  if (existing) return
  const goals = await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .take(200)
  if (goals.length === 0) return
  const done = goals.filter((g) => g.doneAt !== undefined).length
  const kernels = goalKernelsFor(done, goals.length)
  await ctx.db.insert('dayResults', { userId, day, done, total: goals.length, kernels })
  if (kernels > 0) await award(ctx, userId, { key: `goals:${day}`, reason: 'goals', amount: kernels, day })
}

/**
 * After a goal of an already finished day was ticked late: count that day again and give its kernels if they're
 * earned now. Nothing already given is taken back.
 */
export async function recountDay(ctx: MutationCtx, userId: Id<'users'>, day: number) {
  const result = await ctx.db
    .query('dayResults')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .first()
  if (!result) return await settleDay(ctx, userId, day)
  const goals = await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .take(200)
  const done = goals.filter((g) => g.doneAt !== undefined).length
  const kernels = goalKernelsFor(done, goals.length)
  await ctx.db.patch('dayResults', result._id, {
    done,
    total: goals.length,
    kernels: Math.max(result.kernels, kernels),
  })
  if (kernels > 0) await award(ctx, userId, { key: `goals:${day}`, reason: 'goals', amount: kernels, day })
}

/**
 * When the app opens: write the results of the last few days that ended with goals left, so
 * yesterday's result shows this morning. Only the latest one is shown; older ones count quietly.
 * Also remembers the time zone, for server-side "this week".
 */
export const settle = mutation({
  args: { tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const user = await ctx.db.get('users', userId)
    if (!user) return null
    if (user.tzOffset !== args.tzOffset) await ctx.db.patch('users', userId, { tzOffset: args.tzOffset })
    const today = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    const first = Math.max(today - SETTLE_DAYS, dayOf(user._creationTime, offsetMsOf(args.tzOffset)))
    for (let d = first; d < today; d++) await settleDay(ctx, userId, d)
    const unseen = await ctx.db
      .query('dayResults')
      .withIndex('by_user_and_seen', (q) => q.eq('userId', userId).eq('seenAt', undefined))
      .take(20)
    const latest = Math.max(...unseen.map((r) => r.day))
    for (const r of unseen) {
      if (r.day !== latest) await ctx.db.patch('dayResults', r._id, { seenAt: Date.now() })
    }
    return null
  },
})

/** A day's result not shown yet. Waits until the hop (and bag of kernels) has been shown. */
export const unseenResult = query({
  args: { tzOffset: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id('dayResults'),
      // 0 = today (its last goal was just ticked), 1 = yesterday, …
      daysAgo: v.number(),
      done: v.number(),
      total: v.number(),
      kernels: v.number(),
      wake: v.boolean(),
      morning: v.optional(v.boolean()),
      evening: v.optional(v.boolean()),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const step = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_seen', (q) => q.eq('userId', userId).eq('seenAt', undefined))
      .first()
    if (step) return null
    const result = await ctx.db
      .query('dayResults')
      .withIndex('by_user_and_seen', (q) => q.eq('userId', userId).eq('seenAt', undefined))
      .first()
    if (!result) return null
    const earned = await ctx.db
      .query('kernelLedger')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', result.day))
      .take(20)
    return {
      _id: result._id,
      daysAgo: dayOf(Date.now(), offsetMsOf(args.tzOffset)) - result.day,
      done: result.done,
      total: result.total,
      kernels: result.kernels,
      wake: earned.some((k) => k.reason === 'wake'),
      ...(await routineKernels(ctx, userId))(result.day, earned),
    }
  },
})

export const markResultSeen = mutation({
  args: { resultId: v.id('dayResults') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const result = await ctx.db.get('dayResults', args.resultId)
    if (!result || result.userId !== userId) throw new Error('Not found')
    if (result.seenAt === undefined) await ctx.db.patch('dayResults', result._id, { seenAt: Date.now() })
    return null
  },
})

/** Done with the first-time setup (writing weekly and daily goals): show the Goals page itself. */
export const start = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    await ctx.db.patch('users', userId, { cornPathStarted: true })
    return null
  },
})

const dayKernels = {
  goals: v.number(),
  wake: v.boolean(),
  morning: v.optional(v.boolean()),
  evening: v.optional(v.boolean()),
}

/** The board: where my character stands, what it wears, and the kernels of each day on this map. */
export const state = query({
  // day: only so the app asks again after midnight (see src/lib/useToday.ts).
  args: { tzOffset: v.number(), day: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      square: v.number(),
      character: v.number(),
      accessory: v.union(v.string(), v.null()),
      steppedToday: v.boolean(),
      kernels: v.number(),
      // First time here: write weekly and daily goals before seeing the board.
      needsSetup: v.boolean(),
      // A day's kernels: one for its goals, one for waking up on time, and one for each routine
      // (missing when that routine wasn't on). Today: so far.
      today: v.object(dayKernels),
      // The latest squares stepped on, each with its day's kernels (shown when its square is tapped).
      steps: v.array(v.object({ square: v.number(), ...dayKernels })),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const user = await ctx.db.get('users', userId)
    if (!user) return null
    const offsetMs = offsetMsOf(args.tzOffset)
    const today = dayOf(Date.now(), offsetMs)
    const steps = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
      .order('desc')
      .take(MAP_STEPS)
    const first = Math.min(today, ...steps.map((s) => s.day))
    const earned = await ctx.db
      .query('kernelLedger')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).gte('day', first))
      .take(500)
    const goalsEarned = (day: number) =>
      earned.some((k) => k.day === day && k.reason === 'goals') ? 1 : 0
    const woke = (day: number) => earned.some((k) => k.day === day && k.reason === 'wake')
    // Today before its result: what the goals ticked so far would give.
    const todayGoals = await ctx.db
      .query('goals')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', today))
      .take(200)
    const todayLive = goalKernelsFor(todayGoals.filter((g) => g.doneAt !== undefined).length, todayGoals.length)
    const routinesOn = await routineKernels(ctx, userId)
    const kernelsOf = (day: number) => ({
      goals: day === today ? Math.max(goalsEarned(day), todayLive) : goalsEarned(day),
      wake: woke(day),
      ...routinesOn(day, earned),
    })
    let needsSetup = false
    if (user.cornPathStarted !== true) {
      const anyGoal = await ctx.db
        .query('goals')
        .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
        .first()
      const anyWeekly = await ctx.db
        .query('weeklyGoals')
        .withIndex('by_user_and_week', (q) => q.eq('userId', userId))
        .first()
      needsSetup = anyGoal === null && anyWeekly === null
    }
    return {
      square: user.boardSquare ?? 0,
      character: await characterOf(ctx, userId),
      accessory: user.accessory ?? null,
      steppedToday: steps.some((s) => s.day === today),
      kernels: user.kernels ?? 0,
      needsSetup,
      today: kernelsOf(today),
      steps: steps.map((s) => ({ square: s.square, ...kernelsOf(s.day) })),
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


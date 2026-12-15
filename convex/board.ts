import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, mutation, query } from './_generated/server'
import { BONUS_KERNELS, isBonusSquare } from './boardSquares'
import { dayOf, dayStart, offsetMsOf } from './days'
import { award, ownedOf } from './kernels'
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
  // A bag of kernels on a bonus square. (The day's own kernels come with its result: see settleDay.)
  await award(ctx, userId, { key: `goals:${day}`, reason: 'goals', amount: 1, day })
  if (isBonusSquare(square)) await award(ctx, userId, { key: `bonus:${square}`, reason: 'bonus', amount: BONUS_KERNELS })
}

/** Kernels for a day's goals: 1 for half of them done, 2 for three quarters. */
export function goalKernelsFor(done: number, total: number) {
  if (total === 0) return 0
  const share = done / total
  return share >= 0.75 ? 2 : share >= 0.5 ? 1 : 0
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
    .take(20)
  if (goals.length === 0) return
  const done = goals.filter((g) => g.doneAt !== undefined).length
  const kernels = goalKernelsFor(done, goals.length)
  await ctx.db.insert('dayResults', { userId, day, done, total: goals.length, kernels })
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

/** Done with the first-time setup (writing weekly and daily goals): show the Corn Path itself. */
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
      // First time here: write weekly and daily goals before seeing the board.
      needsSetup: v.boolean(),
      // Oldest first, from the day the account was made at most. Each day's three kernels: up to 2
      // for its goals (today: so far) and one for waking up on time.
      recentDays: v.array(
        v.object({
          day: v.number(),
          today: v.boolean(),
          goals: v.number(),
          wake: v.boolean(),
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
      .take(RECENT_DAYS * 4 + 10)
    const goalsEarned = (day: number) =>
      earned.filter((k) => k.day === day && k.reason === 'goals').reduce((sum, k) => sum + k.amount, 0)
    const woke = (day: number) => earned.some((k) => k.day === day && k.reason === 'wake')
    // Today before its result: what the goals ticked so far would give.
    const todayGoals = await ctx.db
      .query('goals')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', today))
      .take(20)
    const todayLive = goalKernelsFor(todayGoals.filter((g) => g.doneAt !== undefined).length, todayGoals.length)
    const recentDays = []
    for (let d = first; d <= today; d++) {
      const goals = d === today ? Math.max(goalsEarned(d), todayLive) : goalsEarned(d)
      recentDays.push({ day: d, today: d === today, goals: Math.min(2, goals), wake: woke(d) })
    }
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
      steppedToday: steppedDays.has(today),
      kernels: user.kernels ?? 0,
      needsSetup,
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


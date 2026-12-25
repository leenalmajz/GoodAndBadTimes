import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, mutation, query } from './_generated/server'
import { WEEKLY_GOAL_KERNELS } from './boardSquares'
import { DAY_MS, dayOf, dayStart, offsetMsOf, weekOf } from './days'
import { award } from './kernels'

/** As many weekly goals as they like: this only stops runaway lists. */
const MAX_WEEKLY_GOALS = 30
/** Weekly goals that pay kernels, each week (so adding many small ones can't earn more). */
const PAID_WEEKLY_GOALS = 5
const MAX_GOAL_LENGTH = 80
/** How many earlier weekly goals are remembered to offer again. */
const MAX_SAVED_WEEKLY = 12
export const MAX_TIMES_A_WEEK = 7

type SupportVia = 'gift' | 'voice' | 'postcard'

/** This week (Monday first) for the user's own day. */
function thisWeek(tzOffset: number | undefined) {
  const offsetMs = offsetMsOf(tzOffset)
  const week = weekOf(dayOf(Date.now(), offsetMs))
  return { week, since: dayStart(week, offsetMs) }
}

/** How I supported a buddy in a week, if I did: a gift, a voice message or a postcard sent from `since` until `until`. */
async function supportedVia(ctx: QueryCtx, userId: Id<'users'>, since: number, until = Number.MAX_SAFE_INTEGER): Promise<SupportVia | null> {
  const gift = await ctx.db
    .query('gifts')
    .withIndex('by_from', (q) => q.eq('fromId', userId).gte('_creationTime', since).lt('_creationTime', until))
    .first()
  if (gift) return 'gift'
  const voice = await ctx.db
    .query('videoMessages')
    .withIndex('by_from', (q) => q.eq('fromId', userId).gte('_creationTime', since).lt('_creationTime', until))
    .first()
  if (voice) return 'voice'
  const postcard = await ctx.db
    .query('postcards')
    .withIndex('by_from', (q) => q.eq('fromId', userId).gte('_creationTime', since).lt('_creationTime', until))
    .first()
  return postcard ? 'postcard' : null
}

/**
 * Called after sending a gift, a voice message or a postcard, from anywhere in the app:
 * "Support a buddy" is done for this week and its kernels are given (once a week).
 */
export async function creditSupport(ctx: MutationCtx, userId: Id<'users'>) {
  const user = await ctx.db.get('users', userId)
  const { week } = thisWeek(user?.tzOffset)
  await award(ctx, userId, { key: `support:${week}`, reason: 'support', amount: WEEKLY_GOAL_KERNELS })
}

/** Times a weekly goal was done: today's goals picked from it and ticked, on any day of its week. */
async function timesDone(ctx: QueryCtx, goal: Doc<'weeklyGoals'>) {
  return (await pickedFrom(ctx, goal)).filter((d) => d.doneAt !== undefined).length
}

const targetOf = (goal: Doc<'weeklyGoals'>) => goal.target ?? 1

/** Whether a weekly goal is done: its count reached its target (or it was ticked before goals had counts). */
async function progressOf(ctx: QueryCtx, goal: Doc<'weeklyGoals'>) {
  const count = await timesDone(ctx, goal)
  const target = targetOf(goal)
  return { count, target, done: count >= target || (goal.target === undefined && goal.doneAt !== undefined) }
}

/**
 * After ticking or unticking a day's goal picked from this weekly goal: count it again, and give
 * the weekly kernels the first time it's reached (at most PAID_WEEKLY_GOALS a week).
 */
export async function recountWeekly(ctx: MutationCtx, weeklyGoalId: Id<'weeklyGoals'>) {
  const goal = await ctx.db.get('weeklyGoals', weeklyGoalId)
  if (!goal) return
  const count = await timesDone(ctx, goal)
  const reached = count >= targetOf(goal)
  if (reached && goal.doneAt === undefined) await ctx.db.patch('weeklyGoals', goal._id, { doneAt: Date.now() })
  if (!reached && goal.doneAt !== undefined) await ctx.db.patch('weeklyGoals', goal._id, { doneAt: undefined })
  if (!reached) return
  const prefix = `weekly:${goal.week}:`
  const paid = await ctx.db
    .query('kernelLedger')
    .withIndex('by_user_and_key', (q) => q.eq('userId', goal.userId).gte('key', prefix).lt('key', `${prefix}~`))
    .take(PAID_WEEKLY_GOALS + 1)
  if (paid.length < PAID_WEEKLY_GOALS) {
    await award(ctx, goal.userId, { key: `${prefix}${goal._id}`, reason: 'weekly', amount: WEEKLY_GOAL_KERNELS })
  }
}

export async function weeklyGoalsOf(ctx: QueryCtx, userId: Id<'users'>, week: number) {
  return await ctx.db
    .query('weeklyGoals')
    .withIndex('by_user_and_week', (q) => q.eq('userId', userId).eq('week', week))
    .take(MAX_WEEKLY_GOALS)
}

const sameText = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

type SavedWeekly = { text: string; target: number }

/** My saved weekly goals, most recent first. Before they were saved, they come from the ones I wrote. */
async function savedWeeklyOf(ctx: QueryCtx, userId: Id<'users'>): Promise<SavedWeekly[]> {
  const user = await ctx.db.get('users', userId)
  if (user?.savedWeeklyGoals) return user.savedWeeklyGoals
  const recent = await ctx.db
    .query('weeklyGoals')
    .withIndex('by_user_and_week', (q) => q.eq('userId', userId))
    .order('desc')
    .take(60)
  const out: SavedWeekly[] = []
  for (const g of recent) {
    if (out.length >= MAX_SAVED_WEEKLY) break
    if (!out.some((s) => sameText(s.text, g.text))) out.push({ text: g.text, target: targetOf(g) })
  }
  return out
}

/** Count the week's goals: for the weekly list, and for picking one into today. */
export async function weeklyProgress(ctx: QueryCtx, userId: Id<'users'>, week: number) {
  const goals = await weeklyGoalsOf(ctx, userId, week)
  return await Promise.all(
    goals.map(async (g) => ({ _id: g._id, text: g.text, ...(await progressOf(ctx, g)) })),
  )
}

/** This week's goals: "Support a buddy" (done by itself) and my own, with their counts. */
export const week = query({
  // day: only so the app asks again after midnight (see src/lib/useToday.ts).
  args: { tzOffset: v.number(), day: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      week: v.number(),
      support: v.object({
        via: v.union(v.literal('gift'), v.literal('voice'), v.literal('postcard'), v.null()),
      }),
      goals: v.array(
        v.object({
          _id: v.id('weeklyGoals'),
          text: v.string(),
          count: v.number(),
          target: v.number(),
          done: v.boolean(),
        }),
      ),
      // Goals from earlier weeks that aren't on this week's list: one tap adds them.
      saved: v.array(v.object({ text: v.string(), target: v.number() })),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const { week, since } = thisWeek(args.tzOffset)
    const goals = await weeklyProgress(ctx, userId, week)
    return {
      week,
      support: { via: await supportedVia(ctx, userId, since) },
      goals,
      saved: (await savedWeeklyOf(ctx, userId)).filter((s) => !goals.some((g) => sameText(g.text, s.text))),
    }
  },
})

/** The cleaned-up words of a weekly goal, or an error that says what's wrong. */
function checkGoal(args: { text: string; times: number }) {
  const text = args.text.trim().replace(/\s+/g, ' ')
  if (!text) throw new Error('Write a goal first')
  if (text.length > MAX_GOAL_LENGTH) throw new Error(`Keep it under ${MAX_GOAL_LENGTH} characters`)
  if (!Number.isInteger(args.times) || args.times < 1 || args.times > MAX_TIMES_A_WEEK) {
    throw new Error(`Between 1 and ${MAX_TIMES_A_WEEK} times a week`)
  }
  return text
}

/** The week's daily goals picked from this weekly goal. */
async function pickedFrom(ctx: QueryCtx, goal: Doc<'weeklyGoals'>) {
  const days = await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', goal.userId).gte('day', goal.week).lt('day', goal.week + 7))
    .take(500)
  return days.filter((d) => d.weeklyGoalId === goal._id)
}

/** What got done last week: each goal ticked, and how often. Nothing about what didn't. */
export const lastWeek = query({
  // day: only so the app asks again after midnight (see src/lib/useToday.ts).
  args: { tzOffset: v.number(), day: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      goals: v.array(v.object({ text: v.string(), count: v.number() })),
      support: v.union(v.literal('gift'), v.literal('voice'), v.literal('postcard'), v.null()),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const { week, since } = thisWeek(args.tzOffset)
    const days = await ctx.db
      .query('goals')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).gte('day', week - 7).lt('day', week))
      .take(500)
    const goals: { text: string; count: number }[] = []
    for (const g of days) {
      if (g.doneAt === undefined) continue
      const same = goals.find((o) => sameText(o.text, g.text))
      if (same) same.count++
      else goals.push({ text: g.text, count: 1 })
    }
    return {
      goals: goals.sort((a, b) => b.count - a.count),
      support: await supportedVia(ctx, userId, since - 7 * DAY_MS, since),
    }
  },
})

/** Change a weekly goal's words or times, keeping its count. Its daily goals this week are renamed along. */
export const edit = mutation({
  args: { goalId: v.id('weeklyGoals'), text: v.string(), times: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('weeklyGoals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    const text = checkGoal(args)
    const others = (await weeklyGoalsOf(ctx, userId, goal.week)).filter((g) => g._id !== goal._id)
    if (others.some((g) => sameText(g.text, text))) throw new Error("That's already on the list")
    const saved = (await savedWeeklyOf(ctx, userId)).filter((s) => !sameText(s.text, goal.text) && !sameText(s.text, text))
    await ctx.db.patch('users', userId, {
      savedWeeklyGoals: [{ text, target: args.times }, ...saved].slice(0, MAX_SAVED_WEEKLY),
    })
    for (const g of await pickedFrom(ctx, goal)) {
      if (g.text === goal.text) await ctx.db.patch('goals', g._id, { text })
    }
    await ctx.db.patch('weeklyGoals', goal._id, { text, target: args.times })
    await recountWeekly(ctx, goal._id)
    return null
  },
})

/** Stop offering one of my earlier weekly goals. */
export const forgetSaved = mutation({
  args: { text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const saved = await savedWeeklyOf(ctx, userId)
    await ctx.db.patch('users', userId, { savedWeeklyGoals: saved.filter((s) => !sameText(s.text, args.text)) })
    return null
  },
})

export const add = mutation({
  args: { text: v.string(), times: v.number(), tzOffset: v.number() },
  returns: v.id('weeklyGoals'),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const text = checkGoal(args)
    const { week } = thisWeek(args.tzOffset)
    const goals = await weeklyGoalsOf(ctx, userId, week)
    if (goals.length >= MAX_WEEKLY_GOALS) throw new Error(`Up to ${MAX_WEEKLY_GOALS} goals a week`)
    if (goals.some((g) => sameText(g.text, text))) throw new Error("That's already on the list")
    // Remember it (most recent first) to offer in later weeks.
    const saved = (await savedWeeklyOf(ctx, userId)).filter((s) => !sameText(s.text, text))
    await ctx.db.patch('users', userId, {
      savedWeeklyGoals: [{ text, target: args.times }, ...saved].slice(0, MAX_SAVED_WEEKLY),
    })
    return await ctx.db.insert('weeklyGoals', { userId, week, text, target: args.times })
  },
})

/** Delete a weekly goal. Today's goals picked from it stay, as ordinary goals. */
export const remove = mutation({
  args: { goalId: v.id('weeklyGoals') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('weeklyGoals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    // Keep offering it, for people whose goals weren't saved yet.
    await ctx.db.patch('users', userId, { savedWeeklyGoals: await savedWeeklyOf(ctx, userId) })
    for (const g of await pickedFrom(ctx, goal)) await ctx.db.patch('goals', g._id, { weeklyGoalId: undefined })
    await ctx.db.delete('weeklyGoals', goal._id)
    return null
  },
})

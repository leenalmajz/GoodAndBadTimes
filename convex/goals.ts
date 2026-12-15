import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type QueryCtx, mutation, query } from './_generated/server'
import { goalsNeeded, isHardDay, maybeStep } from './board'
import { dayOf, offsetMsOf } from './days'

export const MAX_GOALS_PER_DAY = 3
export const MAX_GOAL_LENGTH = 80
/** How many of my own goals are remembered to offer again. */
const MAX_SAVED_GOALS = 12

const sameGoal = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

async function goalsOn(ctx: QueryCtx, userId: Id<'users'>, day: number) {
  return await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .take(20)
}

/** My saved goals. Before goals were saved, they come from the goals I wrote recently. */
async function savedGoalsOf(ctx: QueryCtx, userId: Id<'users'>): Promise<string[]> {
  const user = await ctx.db.get('users', userId)
  if (user?.savedGoals) return user.savedGoals
  const recent = await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
    .order('desc')
    .take(60)
  const out: string[] = []
  for (const g of recent) {
    if (out.length >= MAX_SAVED_GOALS) break
    if (!out.some((t) => sameGoal(t, g.text))) out.push(g.text)
  }
  return out
}

/** Today's goals, how many need ticking (one on a hard day), and whether the character already moved. */
export const today = query({
  args: { tzOffset: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      goals: v.array(v.object({ _id: v.id('goals'), text: v.string(), done: v.boolean() })),
      hardDay: v.boolean(),
      needed: v.number(),
      steppedToday: v.boolean(),
      square: v.number(),
      // Yesterday's goals, offered as "Same as yesterday" while today has none.
      yesterday: v.array(v.string()),
      // Goals I've written before and haven't added today: one tap adds them.
      saved: v.array(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const offsetMs = offsetMsOf(args.tzOffset)
    const day = dayOf(Date.now(), offsetMs)
    const goals = await goalsOn(ctx, userId, day)
    const hardDay = await isHardDay(ctx, userId, day, offsetMs)
    const step = await ctx.db
      .query('boardSteps')
      .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
      .first()
    const user = await ctx.db.get('users', userId)
    const yesterday = goals.length === 0 ? (await goalsOn(ctx, userId, day - 1)).map((g) => g.text) : []
    return {
      goals: goals.map((g) => ({ _id: g._id, text: g.text, done: g.doneAt !== undefined })),
      hardDay,
      needed: goalsNeeded(goals.length, hardDay),
      steppedToday: step !== null,
      square: user?.boardSquare ?? 0,
      yesterday: yesterday.slice(0, MAX_GOALS_PER_DAY),
      saved: (await savedGoalsOf(ctx, userId)).filter((t) => !goals.some((g) => sameGoal(g.text, t))),
    }
  },
})

function cleanText(text: string) {
  const t = text.trim().replace(/\s+/g, ' ')
  if (!t) throw new Error('Write a goal first')
  if (t.length > MAX_GOAL_LENGTH) throw new Error(`Keep it under ${MAX_GOAL_LENGTH} characters`)
  return t
}

/** Add a goal for today (up to three). */
export const add = mutation({
  args: { text: v.string(), tzOffset: v.number() },
  returns: v.id('goals'),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const text = cleanText(args.text)
    const day = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    const goals = await goalsOn(ctx, userId, day)
    if (goals.length >= MAX_GOALS_PER_DAY) throw new Error(`Up to ${MAX_GOALS_PER_DAY} goals a day`)
    if (goals.some((g) => sameGoal(g.text, text))) throw new Error("That's already on today's list")
    // Remember it (most recent first) to offer on later days.
    const saved = [text, ...(await savedGoalsOf(ctx, userId)).filter((t) => !sameGoal(t, text))].slice(0, MAX_SAVED_GOALS)
    await ctx.db.patch('users', userId, { savedGoals: saved })
    return await ctx.db.insert('goals', { userId, day, text })
  },
})

/** Stop offering one of my saved goals. */
export const forgetSaved = mutation({
  args: { text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const saved = await savedGoalsOf(ctx, userId)
    await ctx.db.patch('users', userId, { savedGoals: saved.filter((t) => !sameGoal(t, args.text)) })
    return null
  },
})

/** Bring yesterday's goals back for today, unticked. */
export const copyYesterday = mutation({
  args: { tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const day = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    const existing = await goalsOn(ctx, userId, day)
    const texts = new Set(existing.map((g) => g.text))
    const room = MAX_GOALS_PER_DAY - existing.length
    const toCopy = (await goalsOn(ctx, userId, day - 1)).filter((g) => !texts.has(g.text)).slice(0, Math.max(0, room))
    for (const g of toCopy) await ctx.db.insert('goals', { userId, day, text: g.text })
    return null
  },
})

/** Tick or untick a goal. Ticking can move the character forward; unticking never moves it back. */
export const toggle = mutation({
  args: { goalId: v.id('goals'), tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('goals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    const done = goal.doneAt === undefined
    await ctx.db.patch('goals', goal._id, { doneAt: done ? Date.now() : undefined })
    const offsetMs = offsetMsOf(args.tzOffset)
    // Only today's goals move the character, so an old list can't be ticked for extra steps.
    if (done && goal.day === dayOf(Date.now(), offsetMs)) await maybeStep(ctx, userId, goal.day, offsetMs)
    return null
  },
})

/** Delete a goal. If the ones left are all ticked, that can complete the day too. */
export const remove = mutation({
  args: { goalId: v.id('goals'), tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('goals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    await ctx.db.delete('goals', goal._id)
    const offsetMs = offsetMsOf(args.tzOffset)
    if (goal.day === dayOf(Date.now(), offsetMs)) await maybeStep(ctx, userId, goal.day, offsetMs)
    return null
  },
})

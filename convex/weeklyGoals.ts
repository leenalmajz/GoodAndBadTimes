import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type QueryCtx, mutation, query } from './_generated/server'
import { WEEKLY_GOAL_KERNELS } from './boardSquares'
import { dayOf, dayStart, offsetMsOf, weekOf } from './days'
import { award } from './kernels'

const MAX_WEEKLY_GOALS = 3
const MAX_GOAL_LENGTH = 80

type SupportVia = 'gift' | 'voice' | 'postcard'

/** This week (Monday first) for the user's own day. */
function thisWeek(tzOffset: number) {
  const offsetMs = offsetMsOf(tzOffset)
  const week = weekOf(dayOf(Date.now(), offsetMs))
  return { week, since: dayStart(week, offsetMs) }
}

/** How I supported a buddy this week, if I did: a gift, a voice message or a postcard sent since Monday. */
async function supportedVia(ctx: QueryCtx, userId: Id<'users'>, since: number): Promise<SupportVia | null> {
  const gift = await ctx.db
    .query('gifts')
    .withIndex('by_from', (q) => q.eq('fromId', userId).gte('_creationTime', since))
    .first()
  if (gift) return 'gift'
  const voice = await ctx.db
    .query('videoMessages')
    .withIndex('by_from', (q) => q.eq('fromId', userId).gte('_creationTime', since))
    .first()
  if (voice) return 'voice'
  const postcard = await ctx.db
    .query('postcards')
    .withIndex('by_from', (q) => q.eq('fromId', userId).gte('_creationTime', since))
    .first()
  return postcard ? 'postcard' : null
}

/** This week's goals: "Support a buddy" (done by itself) and up to three of my own. */
export const week = query({
  args: { tzOffset: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      week: v.number(),
      support: v.object({
        via: v.union(v.literal('gift'), v.literal('voice'), v.literal('postcard'), v.null()),
        claimed: v.boolean(),
      }),
      goals: v.array(v.object({ _id: v.id('weeklyGoals'), text: v.string(), done: v.boolean() })),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const { week, since } = thisWeek(args.tzOffset)
    const goals = await ctx.db
      .query('weeklyGoals')
      .withIndex('by_user_and_week', (q) => q.eq('userId', userId).eq('week', week))
      .take(10)
    const claimed = await ctx.db
      .query('kernelLedger')
      .withIndex('by_user_and_key', (q) => q.eq('userId', userId).eq('key', `support:${week}`))
      .first()
    return {
      week,
      support: { via: await supportedVia(ctx, userId, since), claimed: claimed !== null },
      goals: goals.map((g) => ({ _id: g._id, text: g.text, done: g.doneAt !== undefined })),
    }
  },
})

/** Collect the kernels for supporting a buddy this week (once; the app calls it when it sees it done). */
export const claimSupport = mutation({
  args: { tzOffset: v.number() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const { week, since } = thisWeek(args.tzOffset)
    if (!(await supportedVia(ctx, userId, since))) return false
    return await award(ctx, userId, { key: `support:${week}`, reason: 'support', amount: WEEKLY_GOAL_KERNELS })
  },
})

export const add = mutation({
  args: { text: v.string(), tzOffset: v.number() },
  returns: v.id('weeklyGoals'),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const text = args.text.trim().replace(/\s+/g, ' ')
    if (!text) throw new Error('Write a goal first')
    if (text.length > MAX_GOAL_LENGTH) throw new Error(`Keep it under ${MAX_GOAL_LENGTH} characters`)
    const { week } = thisWeek(args.tzOffset)
    const goals = await ctx.db
      .query('weeklyGoals')
      .withIndex('by_user_and_week', (q) => q.eq('userId', userId).eq('week', week))
      .take(10)
    if (goals.length >= MAX_WEEKLY_GOALS) throw new Error(`Up to ${MAX_WEEKLY_GOALS} of your own goals a week`)
    return await ctx.db.insert('weeklyGoals', { userId, week, text })
  },
})

/** Tick or untick a weekly goal. The first tick gives its kernels; unticking doesn't take them back. */
export const toggle = mutation({
  args: { goalId: v.id('weeklyGoals') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('weeklyGoals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    const done = goal.doneAt === undefined
    await ctx.db.patch('weeklyGoals', goal._id, { doneAt: done ? Date.now() : undefined })
    if (done) {
      // At most three paid weekly goals a week, so deleting and re-adding goals can't earn more.
      const prefix = `weekly:${goal.week}:`
      const paid = await ctx.db
        .query('kernelLedger')
        .withIndex('by_user_and_key', (q) => q.eq('userId', userId).gte('key', prefix).lt('key', `${prefix}~`))
        .take(MAX_WEEKLY_GOALS + 1)
      if (paid.length < MAX_WEEKLY_GOALS) {
        await award(ctx, userId, { key: `${prefix}${goal._id}`, reason: 'weekly', amount: WEEKLY_GOAL_KERNELS })
      }
    }
    return null
  },
})

export const remove = mutation({
  args: { goalId: v.id('weeklyGoals') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('weeklyGoals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    await ctx.db.delete('weeklyGoals', goal._id)
    return null
  },
})

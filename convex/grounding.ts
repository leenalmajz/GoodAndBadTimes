import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { SITUATIONS, TASKS_FOR, rankTasks, type Situation } from './groundingTasks'
import { requireUser, usernameOf } from './lib'

const situation = v.union(v.literal('split'), v.literal('numb'), v.literal('overwhelmed'))
const rating = v.union(v.literal('yes'), v.literal('bit'), v.literal('no'))
const RATINGS_CONSIDERED = 60

/** Tasks for each situation, ordered by what has helped me most. */
export const ranked = query({
  args: {},
  returns: v.object({ split: v.array(v.string()), numb: v.array(v.string()), 'overwhelmed': v.array(v.string()) }),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    const result = {} as Record<Situation, string[]>
    for (const s of SITUATIONS) {
      const ratings =
        me === null
          ? []
          : await ctx.db
              .query('groundingRatings')
              .withIndex('by_user_and_situation', (q) => q.eq('userId', me).eq('situation', s))
              .order('desc')
              .take(RATINGS_CONSIDERED)
      result[s] = rankTasks(s, ratings)
    }
    return result
  },
})

/** "Did that help?" */
export const rate = mutation({
  args: { situation, taskId: v.string(), rating },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    if (!(TASKS_FOR[args.situation] as string[]).includes(args.taskId)) throw new Error('Unknown task')
    await ctx.db.insert('groundingRatings', { userId: me, ...args })
    return null
  },
})

/** Kind things buddies have sent me (opened postcards with words), for "both / and". */
export const memories = query({
  args: {},
  returns: v.array(v.object({ fromName: v.string(), message: v.optional(v.string()), drawingUrl: v.optional(v.string()) })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const cards = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(30)
    const opened = cards.filter((c) => c.openedAt !== undefined && (c.message || c.drawingId))
    return await Promise.all(
      opened.slice(0, 12).map(async (c) => ({
        fromName: await usernameOf(ctx, c.fromId),
        message: c.message,
        drawingUrl: c.drawingId ? ((await ctx.storage.getUrl(c.drawingId)) ?? undefined) : undefined,
      })),
    )
  },
})

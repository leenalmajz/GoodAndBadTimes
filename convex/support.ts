import { v } from 'convex/values'
import { query } from './_generated/server'
import { openState, requireUser } from './lib'
import { OPEN_AT_OR_BELOW } from './postcards'
import { OPEN_AT_OR_BELOW as VOICES_OPEN_AT_OR_BELOW } from './videoMessages'

/**
 * The number next to "Get support": what's unopened and can be opened right now.
 * Zero unless the latest check-in is recent and low, so it never nags on an okay day.
 */
export const openNow = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return 0
    if (!(await openState(ctx, me, OPEN_AT_OR_BELOW)).canOpen) return 0
    const postcards = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(50)
    const gifts = await ctx.db
      .query('gifts')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(100)
    const voices = (await openState(ctx, me, VOICES_OPEN_AT_OR_BELOW)).canOpen
      ? await ctx.db
          .query('videoMessages')
          .withIndex('by_to', (q) => q.eq('toId', me))
          .filter((q) => q.eq(q.field('deletedAt'), undefined))
          .order('desc')
          .take(50)
      : []
    return [...postcards, ...gifts, ...voices].filter((r) => r.openedAt === undefined).length
  },
})

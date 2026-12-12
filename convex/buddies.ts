import { v } from 'convex/values'
import { components } from './_generated/api'
import { mutation, query } from './_generated/server'
import { MAX_BUDDIES, requireUser, usernameOf } from './lib'

const linkView = v.object({
  linkId: v.id('buddyLinks'),
  username: v.string(),
  status: v.union(v.literal('pending'), v.literal('accepted')),
})

/** Ask another user (by username) to be your support buddy. */
export const request = mutation({
  args: { username: v.string() },
  returns: v.union(
    v.object({ ok: v.literal(true) }),
    v.object({
      ok: v.literal(false),
      reason: v.union(v.literal('NOT_FOUND'), v.literal('SELF'), v.literal('ALREADY'), v.literal('LIMIT')),
    }),
  ),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const found = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
      username: args.username.trim(),
    })
    const buddyId = found === null ? null : ctx.db.normalizeId('users', found)
    if (buddyId === null) return { ok: false as const, reason: 'NOT_FOUND' as const }
    if (buddyId === me) return { ok: false as const, reason: 'SELF' as const }

    const existing = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner_and_buddy', (q) => q.eq('ownerId', me).eq('buddyId', buddyId))
      .unique()
    if (existing) return { ok: false as const, reason: 'ALREADY' as const }

    const mine = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner', (q) => q.eq('ownerId', me))
      .take(MAX_BUDDIES)
    if (mine.length >= MAX_BUDDIES) return { ok: false as const, reason: 'LIMIT' as const }

    await ctx.db.insert('buddyLinks', { ownerId: me, buddyId, status: 'pending' })
    return { ok: true as const }
  },
})

/** Accept or decline a request someone sent you. */
export const respond = mutation({
  args: { linkId: v.id('buddyLinks'), accept: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const link = await ctx.db.get('buddyLinks', args.linkId)
    if (!link || link.buddyId !== me || link.status !== 'pending') throw new Error('Request not found')
    if (args.accept) await ctx.db.patch('buddyLinks', link._id, { status: 'accepted' })
    else await ctx.db.delete('buddyLinks', link._id)
    return null
  },
})

/** Remove a buddy link. Either side can do this at any time. */
export const remove = mutation({
  args: { linkId: v.id('buddyLinks') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const link = await ctx.db.get('buddyLinks', args.linkId)
    if (!link || (link.ownerId !== me && link.buddyId !== me)) throw new Error('Link not found')
    await ctx.db.delete('buddyLinks', link._id)
    return null
  },
})

/** Your buddies (who your alerts go to) and the people you support. */
export const overview = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ myBuddies: v.array(linkView), supporting: v.array(linkView) }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return null
    const asOwner = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner', (q) => q.eq('ownerId', me))
      .take(MAX_BUDDIES)
    const asBuddy = await ctx.db
      .query('buddyLinks')
      .withIndex('by_buddy', (q) => q.eq('buddyId', me))
      .take(50)
    return {
      myBuddies: await Promise.all(
        asOwner.map(async (l) => ({ linkId: l._id, username: await usernameOf(ctx, l.buddyId), status: l.status })),
      ),
      supporting: await Promise.all(
        asBuddy.map(async (l) => ({ linkId: l._id, username: await usernameOf(ctx, l.ownerId), status: l.status })),
      ),
    }
  },
})

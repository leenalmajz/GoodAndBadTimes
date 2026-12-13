import { v } from 'convex/values'
import { components } from './_generated/api'
import { mutation, query } from './_generated/server'
import { MAX_BUDDIES, linksOf, requireUser, usernameOf } from './lib'

const buddyView = v.object({
  linkId: v.id('buddyLinks'),
  username: v.string(),
  /** accepted, a request I sent, or a request waiting for my answer */
  state: v.union(v.literal('accepted'), v.literal('sent'), v.literal('incoming')),
  /** I've given them my emergency rights */
  iGrant: v.boolean(),
  /** They've given me their emergency rights */
  theyGrant: v.boolean(),
})

/** Ask another user (by username) to be buddies. Nobody gets emergency rights until it's given. */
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

    const links = await linksOf(ctx, me)
    if (links.some((l) => l.ownerId === buddyId || l.buddyId === buddyId)) {
      return { ok: false as const, reason: 'ALREADY' as const }
    }
    if (links.length >= MAX_BUDDIES) return { ok: false as const, reason: 'LIMIT' as const }

    await ctx.db.insert('buddyLinks', { ownerId: me, buddyId, status: 'pending', ownerGrants: false, buddyGrants: false })
    return { ok: true as const }
  },
})

/** Give or take back a buddy's emergency rights: your corn SOS, your recent check-ins, a heads-up after hard days. */
export const setEmergency = mutation({
  args: { linkId: v.id('buddyLinks'), grant: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const link = await ctx.db.get('buddyLinks', args.linkId)
    if (!link || link.status !== 'accepted' || (link.ownerId !== me && link.buddyId !== me)) {
      throw new Error('Buddy not found')
    }
    if (link.ownerId === me) await ctx.db.patch('buddyLinks', link._id, { ownerGrants: args.grant })
    else await ctx.db.patch('buddyLinks', link._id, { buddyGrants: args.grant })
    return null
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

/** Everyone you're buddies with, one list, and who has whose emergency rights. */
export const overview = query({
  args: {},
  returns: v.union(v.null(), v.object({ buddies: v.array(buddyView) })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return null
    const links = await linksOf(ctx, me)
    const buddies = await Promise.all(
      links.map(async (l) => {
        const iOwn = l.ownerId === me
        const accepted = l.status === 'accepted'
        return {
          linkId: l._id,
          username: await usernameOf(ctx, iOwn ? l.buddyId : l.ownerId),
          state: accepted ? ('accepted' as const) : iOwn ? ('sent' as const) : ('incoming' as const),
          iGrant: accepted && (iOwn ? l.ownerGrants !== false : l.buddyGrants === true),
          theyGrant: accepted && (iOwn ? l.buddyGrants === true : l.ownerGrants !== false),
        }
      }),
    )
    buddies.sort((a, b) => a.username.localeCompare(b.username))
    return { buddies }
  },
})

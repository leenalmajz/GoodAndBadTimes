import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { type QueryCtx, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { giftContent, insertGift } from './gifts'
import { linksOf, requireUser, usernameOf } from './lib'
import { NEW_YEAR, localDate, newYearOn } from './newYearEvent'
import { inviteOf, markNewYearSent, patchInvite } from './newYearInvites'
import { insertPostcard, postcardContent } from './postcards'

const hasBuddy = async (ctx: QueryCtx, userId: Id<'users'>) =>
  (await linksOf(ctx, userId)).some((l) => l.status === 'accepted')

const hasSentCard = async (ctx: QueryCtx, userId: Id<'users'>) =>
  (await ctx.db
    .query('postcards')
    .withIndex('by_from', (q) => q.eq('fromId', userId))
    .order('desc')
    .filter((q) => q.eq(q.field('design'), NEW_YEAR.design))
    .first()) !== null

/**
 * Whether to invite me to send a New Year postcard now: at most once per local day, until I've sent something or
 * said I don't want to. `asked`: I tapped the notification, so show it whenever the event is on.
 */
export const invitation = query({
  args: { tzOffset: v.number(), asked: v.optional(v.boolean()) },
  returns: v.union(v.null(), v.object({ hasBuddy: v.boolean() })),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx).catch(() => null)
    const now = Date.now()
    if (me === null || !newYearOn(now, args.tzOffset)) return null
    const row = await inviteOf(ctx, me)
    const over = row?.sentAt !== undefined || row?.declinedAt !== undefined
    if (!args.asked && (over || row?.shownOn === localDate(now, args.tzOffset))) return null
    return { hasBuddy: await hasBuddy(ctx, me) }
  },
})

/** The invitation was shown: not again today, on any device. */
export const markInvited = mutation({
  args: { tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    await patchInvite(ctx, me, { shownOn: localDate(Date.now(), args.tzOffset) })
    return null
  },
})

/** "I don't want to": no more invitations or notifications about it. */
export const decline = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const me = await requireUser(ctx)
    await patchInvite(ctx, me, { declinedAt: Date.now() })
    return null
  },
})

/** Send a New Year postcard and a gift in one go: both arrive, or neither does. One notification. */
export const sendTogether = mutation({
  args: {
    toId: v.id('users'),
    card: v.object({ message: postcardContent.message, sealed: postcardContent.sealed, stickers: postcardContent.stickers }),
    gift: v.object(giftContent),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const postcardId = await insertPostcard(ctx, me, args.toId, { ...args.card, design: NEW_YEAR.design })
    const giftId = await insertGift(ctx, me, args.toId, args.gift, postcardId)
    await ctx.db.patch('postcards', postcardId, { giftId })
    await markNewYearSent(ctx, me)
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
      userId: args.toId,
      title: `🎆🎁 ${await usernameOf(ctx, me)} sent you a New Year postcard and a gift`,
      body: 'Open Purple Corn to see them.',
      tag: `new-year-${postcardId}`,
    })
    return null
  },
})

/** For the invitation notification: people with notifications on and a buddy, who haven't sent a postcard or said no. */
export const pushTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      timeZone: v.union(v.string(), v.null()),
      tzOffset: v.union(v.number(), v.null()),
      lastPush: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const subs = await ctx.db.query('pushSubscriptions').take(2000)
    const out = []
    for (const userId of new Set(subs.map((s) => s.userId))) {
      const row = await inviteOf(ctx, userId)
      if (row?.declinedAt !== undefined) continue
      const user = await ctx.db.get('users', userId)
      if (!user || !(await hasBuddy(ctx, userId)) || (await hasSentCard(ctx, userId))) continue
      out.push({ userId, timeZone: user.timeZone ?? null, tzOffset: user.tzOffset ?? null, lastPush: row?.pushedAt ?? null })
    }
    return out
  },
})

/** Take someone's next notification. False if another run just took it, or they've sent a postcard or said no since. */
export const claimPush = internalMutation({
  args: { userId: v.id('users'), lastPush: v.union(v.number(), v.null()) },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const row = await inviteOf(ctx, args.userId)
    if ((row?.pushedAt ?? null) !== args.lastPush || row?.declinedAt !== undefined) return false
    if (await hasSentCard(ctx, args.userId)) return false
    await patchInvite(ctx, args.userId, { pushedAt: Date.now() })
    return true
  },
})

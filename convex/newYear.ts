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

/** Whether to invite me to send a New Year postcard now: at most once per local day, until I've sent something. */
export const invitation = query({
  args: { tzOffset: v.number() },
  returns: v.union(v.null(), v.object({ hasBuddy: v.boolean() })),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx).catch(() => null)
    const now = Date.now()
    if (me === null || !newYearOn(now, args.tzOffset)) return null
    const row = await inviteOf(ctx, me)
    if (row?.sentAt !== undefined || row?.shownOn === localDate(now, args.tzOffset)) return null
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

/** Send a New Year postcard and a gift in one go: both arrive, or neither does. One notification. */
export const sendTogether = mutation({
  args: {
    toId: v.id('users'),
    card: v.object({ message: postcardContent.message, stickers: postcardContent.stickers }),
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

/** For the invitation notification: people with notifications on, a buddy, and nothing sent or asked yet. */
export const pushTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({ userId: v.id('users'), timeZone: v.union(v.string(), v.null()), tzOffset: v.union(v.number(), v.null()) }),
  ),
  handler: async (ctx) => {
    const subs = await ctx.db.query('pushSubscriptions').take(2000)
    const out = []
    for (const userId of new Set(subs.map((s) => s.userId))) {
      const row = await inviteOf(ctx, userId)
      if (row?.pushedAt !== undefined || row?.sentAt !== undefined) continue
      const user = await ctx.db.get('users', userId)
      if (!user || !(await hasBuddy(ctx, userId))) continue
      out.push({ userId, timeZone: user.timeZone ?? null, tzOffset: user.tzOffset ?? null })
    }
    return out
  },
})

/** Take someone's one notification. False if it was already sent, or they've sent a card since. */
export const claimPush = internalMutation({
  args: { userId: v.id('users') },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const row = await inviteOf(ctx, args.userId)
    if (row?.pushedAt !== undefined || row?.sentAt !== undefined) return false
    await patchInvite(ctx, args.userId, { pushedAt: Date.now() })
    return true
  },
})

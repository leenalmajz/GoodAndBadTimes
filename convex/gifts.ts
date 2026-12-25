import { type ObjectType, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, mutation, query } from './_generated/server'
import { giftShop } from './giftShops'
import { areLinked, deleteFile, requireUser, usernameOf } from './lib'
import { newYearSendable } from './newYearEvent'
import { markNewYearSent } from './newYearInvites'
import { creditSupport } from './weeklyGoals'

const MAX_NOTE = 300
const MAX_FILE_BYTES = 10 * 1024 * 1024
const MAX_SENDS_PER_DAY = 20
const DAY_MS = 24 * 60 * 60 * 1000

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

/** What a gift is made of, for every way of sending one. */
export const giftContent = {
  shopId: v.string(),
  amount: v.number(),
  note: v.optional(v.string()),
  fileId: v.id('_storage'),
}
type GiftContent = ObjectType<typeof giftContent>

/** Check a gift and save it. Shared by sending one alone and together with a postcard. */
export async function insertGift(
  ctx: MutationCtx,
  me: Id<'users'>,
  toId: Id<'users'>,
  gift: GiftContent,
  postcardId?: Id<'postcards'>,
) {
  const shop = giftShop(gift.shopId)
  if (!shop) throw new Error('Unknown shop')
  if (!Number.isFinite(gift.amount) || gift.amount <= 0 || gift.amount > 500) throw new Error('Invalid amount')
  const note = gift.note?.trim() || undefined
  if (note && note.length > MAX_NOTE) throw new Error('Note is too long')
  if (toId === me || !(await areLinked(ctx, me, toId))) throw new Error('You can only send gifts to your buddies')

  const file = await ctx.db.system.get('_storage', gift.fileId)
  const fileKind = file?.contentType === 'application/pdf' ? 'pdf' : file?.contentType === 'image/jpeg' ? 'image' : null
  if (!file || !fileKind || file.size > MAX_FILE_BYTES) throw new Error('Voucher file could not be attached')

  const recent = await ctx.db
    .query('gifts')
    .withIndex('by_from', (q) => q.eq('fromId', me).gte('_creationTime', Date.now() - DAY_MS))
    .take(MAX_SENDS_PER_DAY)
  if (recent.length >= MAX_SENDS_PER_DAY) throw new Error("You've sent a lot today. Try again tomorrow.")

  const id = await ctx.db.insert('gifts', {
    fromId: me,
    toId,
    shopId: shop.id,
    amount: Math.round(gift.amount * 100) / 100,
    note,
    fileId: gift.fileId,
    fileKind,
    postcardId,
  })
  // "Support a buddy" is done for this week, wherever it was sent from.
  await creditSupport(ctx, me)
  return id
}

/** Wrap a voucher for a buddy. newYear: sent from the New Year invitation, which then stops asking. */
export const send = mutation({
  args: { toId: v.id('users'), ...giftContent, newYear: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { toId, newYear, ...gift }) => {
    const me = await requireUser(ctx)
    await insertGift(ctx, me, toId, gift)
    if (newYear && newYearSendable(Date.now())) await markNewYearSent(ctx, me)
    const from = await usernameOf(ctx, me)
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
      userId: toId,
      title: `🎁 ${from} sent you a gift`,
      body: 'Open Purple Corn to unwrap it.',
      tag: 'gift',
    })
    return null
  },
})

const receivedGift = v.object({
  _id: v.id('gifts'),
  fromName: v.string(),
  sentAt: v.number(),
  opened: v.boolean(),
  usedAt: v.optional(v.number()),
  // The postcard it was sent with: that opens first.
  postcardId: v.optional(v.id('postcards')),
  // Only once unwrapped:
  shopId: v.optional(v.string()),
  amount: v.optional(v.number()),
  note: v.optional(v.string()),
  fileUrl: v.optional(v.string()),
  fileKind: v.optional(v.union(v.literal('pdf'), v.literal('image'))),
})

/** Gifts sent to me, newest first. What's inside stays hidden until unwrapped. */
export const inbox = query({
  args: {},
  returns: v.array(receivedGift),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('gifts')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(100)
    return await Promise.all(
      rows.map(async (g) => {
        const opened = g.openedAt !== undefined
        return {
          _id: g._id,
          fromName: await usernameOf(ctx, g.fromId),
          sentAt: g._creationTime,
          opened,
          usedAt: g.usedAt,
          postcardId: g.postcardId,
          ...(opened
            ? {
                shopId: g.shopId,
                amount: g.amount,
                note: g.note,
                fileUrl: (await ctx.storage.getUrl(g.fileId)) ?? undefined,
                fileKind: g.fileKind,
              }
            : {}),
        }
      }),
    )
  },
})

export const unopenedCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return 0
    const rows = await ctx.db
      .query('gifts')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(100)
    return rows.filter((g) => g.openedAt === undefined).length
  },
})

export const open = mutation({
  args: { giftId: v.id('gifts') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const gift = await ctx.db.get('gifts', args.giftId)
    if (!gift || gift.toId !== me || gift.deletedAt !== undefined) throw new Error('Gift not found')
    if (gift.openedAt === undefined) await ctx.db.patch('gifts', gift._id, { openedAt: Date.now() })
    return null
  },
})

/** "I used it" (or undo). The giver gets a little thank-you the first time. */
export const setUsed = mutation({
  args: { giftId: v.id('gifts'), used: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const gift = await ctx.db.get('gifts', args.giftId)
    if (!gift || gift.toId !== me || gift.openedAt === undefined || gift.deletedAt !== undefined) throw new Error('Gift not found')
    if (args.used && gift.usedAt === undefined) {
      await ctx.db.patch('gifts', gift._id, { usedAt: Date.now() })
      const shop = giftShop(gift.shopId)
      await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
        userId: gift.fromId,
        title: `💜 ${await usernameOf(ctx, me)} used your gift`,
        body: shop ? `Your ${shop.name} voucher made their day.` : 'Your voucher made their day.',
        tag: `gift-used-${gift._id}`,
      })
    } else if (!args.used && gift.usedAt !== undefined) {
      await ctx.db.patch('gifts', gift._id, { usedAt: undefined })
    }
    return null
  },
})

/** Gifts I've sent, with how they're doing (wrapped / opened / used). */
export const sent = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id('gifts'),
      toName: v.string(),
      shopId: v.string(),
      amount: v.number(),
      sentAt: v.number(),
      status: v.union(v.literal('wrapped'), v.literal('opened'), v.literal('used')),
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('gifts')
      .withIndex('by_from', (q) => q.eq('fromId', me))
      .order('desc')
      .take(30)
    return await Promise.all(
      rows.map(async (g) => ({
        _id: g._id,
        toName: await usernameOf(ctx, g.toId),
        shopId: g.shopId,
        amount: g.amount,
        sentAt: g._creationTime,
        status: g.usedAt !== undefined ? ('used' as const) : g.openedAt !== undefined ? ('opened' as const) : ('wrapped' as const),
      })),
    )
  },
})

/** Delete a gift I've unwrapped, with its voucher, for good. A postcard it came with stays. */
export const remove = mutation({
  args: { giftId: v.id('gifts') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const gift = await ctx.db.get('gifts', args.giftId)
    if (!gift || gift.toId !== me || gift.openedAt === undefined) throw new Error('Gift not found')
    if (gift.deletedAt !== undefined) return null
    await deleteFile(ctx, gift.fileId)
    if (gift.postcardId) await ctx.db.patch('postcards', gift.postcardId, { giftId: undefined })
    await ctx.db.patch('gifts', gift._id, { deletedAt: Date.now(), note: undefined, postcardId: undefined })
    return null
  },
})

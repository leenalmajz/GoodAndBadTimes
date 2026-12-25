import { type ObjectType, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, mutation, query } from './_generated/server'
import { areLinked, characterOf, deleteFile, openState, requireUser, usernameOf } from './lib'
import { NEW_YEAR, newYearSendable } from './newYearEvent'
import { markNewYearSent } from './newYearInvites'
import { creditSupport } from './weeklyGoals'
import { checkSealed, isSealedFile } from './sealed'
import { MAX_STICKERS as MAX_CARD_STICKERS, isValidPlacement } from './stickers'

/** Postcards are for hard days: they open when the latest check-in is "Not doing well" or lower. */
export const OPEN_AT_OR_BELOW = 30

const cardSticker = v.object({
  id: v.string(),
  x: v.number(),
  y: v.number(),
  r: v.number(),
  side: v.union(v.literal('front'), v.literal('back')),
})

const MAX_MESSAGE = 500
const MAX_DRAWING_BYTES = 2 * 1024 * 1024
const MAX_SENDS_PER_DAY = 30
const DAY_MS = 24 * 60 * 60 * 1000

/** People I can send postcards to: everyone I'm linked with, either direction. */
export const contacts = query({
  args: {},
  returns: v.array(v.object({ userId: v.id('users'), username: v.string(), character: v.number() })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const asOwner = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner', (q) => q.eq('ownerId', me))
      .take(20)
    const asBuddy = await ctx.db
      .query('buddyLinks')
      .withIndex('by_buddy', (q) => q.eq('buddyId', me))
      .take(50)
    const ids = new Set<Id<'users'>>()
    for (const l of asOwner) if (l.status === 'accepted') ids.add(l.buddyId)
    for (const l of asBuddy) if (l.status === 'accepted') ids.add(l.ownerId)
    return await Promise.all(
      [...ids].map(async (userId) => ({
        userId,
        username: await usernameOf(ctx, userId),
        character: await characterOf(ctx, userId),
      })),
    )
  },
})

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

/** What a postcard is made of, for every way of sending one. */
export const postcardContent = {
  message: v.optional(v.string()),
  /** Instead of a message, when it's locked for the receiver. The drawing is locked too then. */
  sealed: v.optional(v.string()),
  drawingId: v.optional(v.id('_storage')),
  stickers: v.optional(v.array(cardSticker)),
  design: v.optional(v.literal(NEW_YEAR.design)),
}
type PostcardContent = ObjectType<typeof postcardContent>

/** Check a postcard and save it. Shared by sending one alone and together with a gift. */
export async function insertPostcard(ctx: MutationCtx, me: Id<'users'>, toId: Id<'users'>, card: PostcardContent) {
  const message = card.message?.trim() || undefined
  const stickers = card.stickers ?? []
  if (card.sealed !== undefined) {
    if (message) throw new Error('A locked postcard has no other text')
    checkSealed(card.sealed, MAX_MESSAGE)
  }
  if (stickers.length > MAX_CARD_STICKERS || !stickers.every(isValidPlacement)) throw new Error('Invalid stickers')
  if (card.design) {
    if (!newYearSendable(Date.now())) throw new Error('This postcard is no longer available')
    if (card.drawingId) throw new Error('This postcard already has a picture')
  } else if (!message && card.sealed === undefined && !card.drawingId && stickers.length === 0) throw new Error('Write or draw something first')
  if (message && message.length > MAX_MESSAGE) throw new Error('Message is too long')
  if (toId === me || !(await areLinked(ctx, me, toId))) throw new Error('You can only send to your buddies')

  if (card.drawingId) {
    const file = await ctx.db.system.get('_storage', card.drawingId)
    const okType = file?.contentType === 'image/png' || file?.contentType === 'image/jpeg'
    const ok =
      card.sealed !== undefined
        ? await isSealedFile(ctx, card.drawingId, MAX_DRAWING_BYTES)
        : file && okType && file.size <= MAX_DRAWING_BYTES
    if (!ok) throw new Error('Drawing could not be attached')
  }

  const recent = await ctx.db
    .query('postcards')
    .withIndex('by_from', (q) => q.eq('fromId', me).gte('_creationTime', Date.now() - DAY_MS))
    .take(MAX_SENDS_PER_DAY)
  if (recent.length >= MAX_SENDS_PER_DAY) throw new Error("You've sent a lot today. Try again tomorrow.")

  const id = await ctx.db.insert('postcards', {
    fromId: me,
    toId,
    message,
    sealed: card.sealed,
    drawingId: card.drawingId,
    stickers: stickers.length > 0 ? stickers : undefined,
    design: card.design,
  })
  // "Support a buddy" is done for this week, wherever it was sent from.
  await creditSupport(ctx, me)
  return id
}

export const send = mutation({
  args: { toId: v.id('users'), ...postcardContent },
  returns: v.null(),
  handler: async (ctx, { toId, ...card }) => {
    const me = await requireUser(ctx)
    const id = await insertPostcard(ctx, me, toId, card)
    // Regular postcards wait quietly for a hard day. A New Year card can be opened right away, so say so.
    if (card.design) {
      await markNewYearSent(ctx, me)
      await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
        userId: toId,
        title: `🎆 ${await usernameOf(ctx, me)} sent you a New Year postcard`,
        body: 'Open Purple Corn to see it.',
        tag: `new-year-${id}`,
      })
    }
    return null
  },
})

/**
 * My envelopes, newest first. Content is only included once opened.
 * The top-level canOpen is for regular postcards; each card says whether it can be opened now (New Year cards always can).
 */
export const inbox = query({
  args: {},
  returns: v.object({
    canOpen: v.boolean(),
    reason: v.optional(v.union(v.literal('NO_RECENT_CHECKIN'), v.literal('FEELING_OKAY'))),
    me: v.string(),
    cards: v.array(
      v.object({
        _id: v.id('postcards'),
        fromName: v.string(),
        sentAt: v.number(),
        opened: v.boolean(),
        canOpen: v.boolean(),
        design: v.optional(v.literal(NEW_YEAR.design)),
        // The gift it was sent with, once the card is open.
        giftId: v.optional(v.id('gifts')),
        message: v.optional(v.string()),
        sealed: v.optional(v.string()),
        drawingUrl: v.optional(v.string()),
        stickers: v.array(cardSticker),
      }),
    ),
  }),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return { canOpen: false, reason: 'NO_RECENT_CHECKIN' as const, me: '', cards: [] }
    const state = await openState(ctx, me, OPEN_AT_OR_BELOW)
    const rows = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(50)
    const cards = await Promise.all(
      rows.map(async (c) => {
        const opened = c.openedAt !== undefined
        return {
          _id: c._id,
          fromName: await usernameOf(ctx, c.fromId),
          sentAt: c._creationTime,
          opened,
          canOpen: opened || c.design !== undefined || state.canOpen,
          design: c.design,
          giftId: opened ? c.giftId : undefined,
          message: opened ? c.message : undefined,
          sealed: opened ? c.sealed : undefined,
          drawingUrl: opened && c.drawingId ? ((await ctx.storage.getUrl(c.drawingId)) ?? undefined) : undefined,
          stickers: opened ? (c.stickers ?? []) : [],
        }
      }),
    )
    return {
      canOpen: state.canOpen,
      reason: state.canOpen ? undefined : state.reason,
      me: await usernameOf(ctx, me),
      cards,
    }
  },
})

/** Number of unopened postcards. Only for installed apps not updated yet: the badge now uses support.openNow. */
export const unopenedCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return 0
    const rows = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(50)
    return rows.filter((c) => c.openedAt === undefined).length
  },
})

/** Open an envelope. Allowed only when the latest check-in is low enough, or any time for a New Year card. */
export const open = mutation({
  args: { postcardId: v.id('postcards') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const card = await ctx.db.get('postcards', args.postcardId)
    if (!card || card.toId !== me || card.deletedAt !== undefined) throw new Error('Postcard not found')
    if (card.openedAt !== undefined) return null
    if (!card.design) {
      const state = await openState(ctx, me, OPEN_AT_OR_BELOW)
      if (!state.canOpen) throw new Error('Postcards open when you are not feeling okay')
    }
    await ctx.db.patch('postcards', card._id, { openedAt: Date.now() })
    return null
  },
})

/** Swap a postcard I've opened for its locked version, made on my phone. The readable one is deleted. */
export const lock = mutation({
  args: { postcardId: v.id('postcards'), sealed: v.string(), drawingId: v.optional(v.id('_storage')) },
  returns: v.null(),
  handler: async (ctx, { postcardId, sealed, drawingId }) => {
    const me = await requireUser(ctx)
    const card = await ctx.db.get('postcards', postcardId)
    if (!card || card.toId !== me || card.openedAt === undefined || card.deletedAt !== undefined)
      throw new Error('Postcard not found')
    if (card.sealed !== undefined) return null
    // Nothing may get lost on the way: the same drawing, locked.
    if (!!card.drawingId !== !!drawingId) throw new Error('The drawing is missing')
    checkSealed(sealed, MAX_MESSAGE)
    if (drawingId && !(await isSealedFile(ctx, drawingId, MAX_DRAWING_BYTES))) throw new Error('Drawing could not be attached')
    await ctx.db.patch('postcards', postcardId, { sealed, drawingId, message: undefined })
    if (card.drawingId) await deleteFile(ctx, card.drawingId)
    return null
  },
})

/** Delete a postcard I've opened, for good. A gift that came with it stays. */
export const remove = mutation({
  args: { postcardId: v.id('postcards') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const card = await ctx.db.get('postcards', args.postcardId)
    if (!card || card.toId !== me || card.openedAt === undefined) throw new Error('Postcard not found')
    if (card.deletedAt !== undefined) return null
    if (card.drawingId) await deleteFile(ctx, card.drawingId)
    if (card.giftId) await ctx.db.patch('gifts', card.giftId, { postcardId: undefined })
    await ctx.db.patch('postcards', card._id, {
      deletedAt: Date.now(),
      message: undefined,
      sealed: undefined,
      drawingId: undefined,
      stickers: undefined,
      giftId: undefined,
    })
    return null
  },
})

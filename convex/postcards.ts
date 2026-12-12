import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { mutation, query, type QueryCtx } from './_generated/server'
import { requireUser, usernameOf } from './lib'

/** Postcards open only when the latest check-in is below "Okay" and recent. */
export const OPEN_BELOW_SCORE = 55
const RECENT_CHECKIN_MS = 6 * 60 * 60 * 1000
const MAX_MESSAGE = 500
const MAX_DRAWING_BYTES = 2 * 1024 * 1024
const MAX_SENDS_PER_DAY = 30
const DAY_MS = 24 * 60 * 60 * 1000

type OpenState = { canOpen: true } | { canOpen: false; reason: 'NO_RECENT_CHECKIN' | 'FEELING_OKAY' }

async function openState(ctx: QueryCtx, me: Id<'users'>): Promise<OpenState> {
  const latest = await ctx.db
    .query('moodLogs')
    .withIndex('by_user', (q) => q.eq('userId', me))
    .order('desc')
    .first()
  if (!latest || latest._creationTime < Date.now() - RECENT_CHECKIN_MS) {
    return { canOpen: false, reason: 'NO_RECENT_CHECKIN' }
  }
  return latest.score < OPEN_BELOW_SCORE ? { canOpen: true } : { canOpen: false, reason: 'FEELING_OKAY' }
}

/** Linked in either direction with an accepted buddy link. */
async function areLinked(ctx: QueryCtx, a: Id<'users'>, b: Id<'users'>): Promise<boolean> {
  for (const [ownerId, buddyId] of [
    [a, b],
    [b, a],
  ]) {
    const link = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner_and_buddy', (q) => q.eq('ownerId', ownerId).eq('buddyId', buddyId))
      .unique()
    if (link?.status === 'accepted') return true
  }
  return false
}

/** People I can send postcards to: everyone I'm linked with, either direction. */
export const contacts = query({
  args: {},
  returns: v.array(v.object({ userId: v.id('users'), username: v.string() })),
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
    return await Promise.all([...ids].map(async (userId) => ({ userId, username: await usernameOf(ctx, userId) })))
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

export const send = mutation({
  args: {
    toId: v.id('users'),
    message: v.optional(v.string()),
    drawingId: v.optional(v.id('_storage')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const message = args.message?.trim() || undefined
    if (!message && !args.drawingId) throw new Error('Write or draw something first')
    if (message && message.length > MAX_MESSAGE) throw new Error('Message is too long')
    if (args.toId === me || !(await areLinked(ctx, me, args.toId))) throw new Error('You can only send to your buddies')

    if (args.drawingId) {
      const file = await ctx.db.system.get('_storage', args.drawingId)
      const okType = file?.contentType === 'image/png' || file?.contentType === 'image/jpeg'
      if (!file || !okType || file.size > MAX_DRAWING_BYTES) throw new Error('Drawing could not be attached')
    }

    const recent = await ctx.db
      .query('postcards')
      .withIndex('by_from', (q) => q.eq('fromId', me).gte('_creationTime', Date.now() - DAY_MS))
      .take(MAX_SENDS_PER_DAY)
    if (recent.length >= MAX_SENDS_PER_DAY) throw new Error("You've sent a lot today. Try again tomorrow.")

    await ctx.db.insert('postcards', { fromId: me, toId: args.toId, message, drawingId: args.drawingId })
    return null
  },
})

/** My envelopes, newest first. Content is only included once opened. */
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
        message: v.optional(v.string()),
        drawingUrl: v.optional(v.string()),
      }),
    ),
  }),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return { canOpen: false, reason: 'NO_RECENT_CHECKIN' as const, me: '', cards: [] }
    const state = await openState(ctx, me)
    const rows = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', me))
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
          message: opened ? c.message : undefined,
          drawingUrl: opened && c.drawingId ? ((await ctx.storage.getUrl(c.drawingId)) ?? undefined) : undefined,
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

/** Number of unopened postcards, for the badge. */
export const unopenedCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return 0
    const rows = await ctx.db
      .query('postcards')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .order('desc')
      .take(50)
    return rows.filter((c) => c.openedAt === undefined).length
  },
})

/** Open an envelope. Allowed only when the latest check-in is low enough. */
export const open = mutation({
  args: { postcardId: v.id('postcards') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const card = await ctx.db.get('postcards', args.postcardId)
    if (!card || card.toId !== me) throw new Error('Postcard not found')
    if (card.openedAt !== undefined) return null
    const state = await openState(ctx, me)
    if (!state.canOpen) throw new Error('Postcards open when you are not feeling okay')
    await ctx.db.patch('postcards', card._id, { openedAt: Date.now() })
    return null
  },
})

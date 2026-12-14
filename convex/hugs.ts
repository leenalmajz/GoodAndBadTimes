import { v } from 'convex/values'
import { internal } from './_generated/api'
import { mutation, query } from './_generated/server'
import { areLinked, characterOf, requireUser, usernameOf } from './lib'

const MAX_NOTE = 140
const MAX_SENDS_PER_DAY = 60
const DAY_MS = 24 * 60 * 60 * 1000

/** Send a hug to a buddy. They get a notification, and see it full screen the next time they open the app. */
export const send = mutation({
  args: { toId: v.id('users'), note: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const note = args.note?.trim() || undefined
    if (note && note.length > MAX_NOTE) throw new Error('Message is too long')
    if (args.toId === me || !(await areLinked(ctx, me, args.toId))) throw new Error('You can only hug your buddies')

    const recent = await ctx.db
      .query('hugs')
      .withIndex('by_from', (q) => q.eq('fromId', me).gte('_creationTime', Date.now() - DAY_MS))
      .take(MAX_SENDS_PER_DAY)
    if (recent.length >= MAX_SENDS_PER_DAY) throw new Error("That's a lot of hugs today 💜 Try again tomorrow.")

    await ctx.db.insert('hugs', { fromId: me, toId: args.toId, note })
    const from = await usernameOf(ctx, me)
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
      userId: args.toId,
      title: `🫂 ${from} sent you a hug`,
      body: note ?? 'Open Purple Corn to feel it.',
      tag: 'hug',
    })
    return null
  },
})

/** Hugs I haven't seen yet, oldest first. */
export const unseen = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id('hugs'),
      fromId: v.id('users'),
      fromName: v.string(),
      fromCharacter: v.number(),
      note: v.optional(v.string()),
      sentAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('hugs')
      .withIndex('by_to_and_seen', (q) => q.eq('toId', me).eq('seenAt', undefined))
      .take(30)
    return await Promise.all(
      rows.map(async (h) => ({
        _id: h._id,
        fromId: h.fromId,
        fromName: await usernameOf(ctx, h.fromId),
        fromCharacter: await characterOf(ctx, h.fromId),
        note: h.note,
        sentAt: h._creationTime,
      })),
    )
  },
})

export const markSeen = mutation({
  args: { hugId: v.id('hugs') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const hug = await ctx.db.get('hugs', args.hugId)
    if (!hug || hug.toId !== me) throw new Error('Hug not found')
    if (hug.seenAt === undefined) await ctx.db.patch('hugs', hug._id, { seenAt: Date.now() })
    return null
  },
})

/** My recently sent hugs, and whether they've been felt yet. */
export const sent = query({
  args: {},
  returns: v.array(v.object({ _id: v.id('hugs'), toName: v.string(), sentAt: v.number(), felt: v.boolean() })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('hugs')
      .withIndex('by_from', (q) => q.eq('fromId', me))
      .order('desc')
      .take(5)
    return await Promise.all(
      rows.map(async (h) => ({
        _id: h._id,
        toName: await usernameOf(ctx, h.toId),
        sentAt: h._creationTime,
        felt: h.seenAt !== undefined,
      })),
    )
  },
})

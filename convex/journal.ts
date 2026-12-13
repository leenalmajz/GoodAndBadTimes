import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { requireUser } from './lib'
import { MAX_STICKERS, isStickerId } from './stickers'

const MAX_TITLE = 120
const MAX_BODY = 10_000
const MAX_DRAWING_BYTES = 2 * 1024 * 1024
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const MAX_PAGES_SHOWN = 300

/** A sticker dropped on the page: x/y are percentages of the page, r is a tilt in degrees. */
const placedSticker = v.object({ id: v.string(), x: v.number(), y: v.number(), r: v.number() })
const stickerOut = v.object({ id: v.string(), x: v.optional(v.number()), y: v.optional(v.number()), r: v.optional(v.number()) })

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

/** My journal pages, oldest first (like a book), limited to the latest 300. */
export const pages = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id('journalEntries'),
      _creationTime: v.number(),
      title: v.optional(v.string()),
      body: v.string(),
      drawingUrl: v.optional(v.string()),
      photoUrl: v.optional(v.string()),
      stickers: v.array(stickerOut),
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const newestFirst = await ctx.db
      .query('journalEntries')
      .withIndex('by_user', (q) => q.eq('userId', me))
      .order('desc')
      .take(MAX_PAGES_SHOWN)
    const entries = await Promise.all(
      newestFirst.map(async (e) => ({
        _id: e._id,
        _creationTime: e._creationTime,
        title: e.title,
        body: e.body,
        drawingUrl: e.drawingId ? ((await ctx.storage.getUrl(e.drawingId)) ?? undefined) : undefined,
        photoUrl: e.photoId ? ((await ctx.storage.getUrl(e.photoId)) ?? undefined) : undefined,
        stickers: (e.stickers ?? []).map((s) => (typeof s === 'string' ? { id: s } : s)),
      })),
    )
    return entries.reverse()
  },
})

export const add = mutation({
  args: {
    title: v.optional(v.string()),
    body: v.string(),
    drawingId: v.optional(v.id('_storage')),
    photoId: v.optional(v.id('_storage')),
    stickers: v.optional(v.array(placedSticker)),
  },
  returns: v.id('journalEntries'),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const title = args.title?.trim().slice(0, MAX_TITLE) || undefined
    const body = args.body.trim()
    const stickers = args.stickers ?? []
    const inRange = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi
    const validSticker = (s: (typeof stickers)[number]) =>
      isStickerId(s.id) && inRange(s.x, 0, 100) && inRange(s.y, 0, 100) && inRange(s.r, -30, 30)
    if (stickers.length > MAX_STICKERS || !stickers.every(validSticker)) throw new Error('Invalid stickers')
    if (args.drawingId && args.photoId) throw new Error('Add either a sketch or a photo')
    if (!body && !args.drawingId && !args.photoId && stickers.length === 0) throw new Error('Write or draw something first')
    if (body.length > MAX_BODY) throw new Error('That entry is too long')
    if (args.drawingId) {
      const file = await ctx.db.system.get('_storage', args.drawingId)
      const okType = file?.contentType === 'image/png' || file?.contentType === 'image/jpeg'
      if (!file || !okType || file.size > MAX_DRAWING_BYTES) throw new Error('Sketch could not be attached')
    }
    if (args.photoId) {
      const file = await ctx.db.system.get('_storage', args.photoId)
      if (!file || file.contentType !== 'image/jpeg' || file.size > MAX_PHOTO_BYTES) throw new Error('Photo could not be attached')
    }
    return await ctx.db.insert('journalEntries', {
      userId: me,
      title,
      body,
      drawingId: args.drawingId,
      photoId: args.photoId,
      stickers: stickers.length > 0 ? stickers : undefined,
    })
  },
})

export const remove = mutation({
  args: { entryId: v.id('journalEntries') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const entry = await ctx.db.get('journalEntries', args.entryId)
    if (!entry || entry.userId !== me) throw new Error('Entry not found')
    if (entry.drawingId) await ctx.storage.delete(entry.drawingId)
    if (entry.photoId) await ctx.storage.delete(entry.photoId)
    await ctx.db.delete('journalEntries', entry._id)
    return null
  },
})

import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, mutation, query } from './_generated/server'
import { deleteFile, requireUser } from './lib'
import { checkSealed, isSealedFile } from './sealed'
import { MAX_STICKERS, isValidPlacement } from './stickers'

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
      // Locked on the phone: the title and text are in here, and the files are locked too.
      sealed: v.optional(v.string()),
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
        sealed: e.sealed,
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
    sealed: v.optional(v.string()),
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
    if (stickers.length > MAX_STICKERS || !stickers.every(isValidPlacement)) throw new Error('Invalid stickers')
    if (args.drawingId && args.photoId) throw new Error('Add either a sketch or a photo')
    if (args.sealed !== undefined) {
      if (title || body) throw new Error('A locked page has no other text')
      checkSealed(args.sealed, MAX_TITLE + MAX_BODY)
    } else if (!body && !args.drawingId && !args.photoId && stickers.length === 0) throw new Error('Write or draw something first')
    if (body.length > MAX_BODY) throw new Error('That entry is too long')
    if (args.sealed !== undefined) await checkSealedFiles(ctx, args)
    else if (args.drawingId) {
      const file = await ctx.db.system.get('_storage', args.drawingId)
      const okType = file?.contentType === 'image/png' || file?.contentType === 'image/jpeg'
      if (!file || !okType || file.size > MAX_DRAWING_BYTES) throw new Error('Sketch could not be attached')
    }
    if (args.photoId && args.sealed === undefined) {
      const file = await ctx.db.system.get('_storage', args.photoId)
      if (!file || file.contentType !== 'image/jpeg' || file.size > MAX_PHOTO_BYTES) throw new Error('Photo could not be attached')
    }
    return await ctx.db.insert('journalEntries', {
      userId: me,
      title,
      body,
      sealed: args.sealed,
      drawingId: args.drawingId,
      photoId: args.photoId,
      stickers: stickers.length > 0 ? stickers : undefined,
    })
  },
})

async function checkSealedFiles(ctx: MutationCtx, files: { drawingId?: Id<'_storage'>; photoId?: Id<'_storage'> }) {
  if (files.drawingId && !(await isSealedFile(ctx, files.drawingId, MAX_DRAWING_BYTES)))
    throw new Error('Sketch could not be attached')
  if (files.photoId && !(await isSealedFile(ctx, files.photoId, MAX_PHOTO_BYTES)))
    throw new Error('Photo could not be attached')
}

/** Swap one of my older pages for its locked version, made on my phone. The readable text and files are deleted. */
export const lock = mutation({
  args: {
    entryId: v.id('journalEntries'),
    sealed: v.string(),
    drawingId: v.optional(v.id('_storage')),
    photoId: v.optional(v.id('_storage')),
  },
  returns: v.null(),
  handler: async (ctx, { entryId, ...locked }) => {
    const me = await requireUser(ctx)
    const entry = await ctx.db.get('journalEntries', entryId)
    if (!entry || entry.userId !== me) throw new Error('Entry not found')
    if (entry.sealed !== undefined) return null
    // Nothing may get lost on the way: the same files, locked.
    if (!!entry.drawingId !== !!locked.drawingId || !!entry.photoId !== !!locked.photoId) throw new Error('A file is missing')
    checkSealed(locked.sealed, MAX_TITLE + MAX_BODY)
    await checkSealedFiles(ctx, locked)
    await ctx.db.patch('journalEntries', entryId, { ...locked, title: undefined, body: '' })
    if (entry.drawingId) await deleteFile(ctx, entry.drawingId)
    if (entry.photoId) await deleteFile(ctx, entry.photoId)
    return null
  },
})

export const remove = mutation({
  args: { entryId: v.id('journalEntries') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const entry = await ctx.db.get('journalEntries', args.entryId)
    if (!entry || entry.userId !== me) throw new Error('Entry not found')
    if (entry.drawingId) await deleteFile(ctx, entry.drawingId)
    if (entry.photoId) await deleteFile(ctx, entry.photoId)
    await ctx.db.delete('journalEntries', entry._id)
    return null
  },
})

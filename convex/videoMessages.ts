import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { areLinked, deleteFile, openState, requireUser, usernameOf } from './lib'
import { checkSealed, isSealedFile } from './sealed'
import { creditSupport } from './weeklyGoals'

// Voice messages (older messages are videos; the table keeps its original name).

/** Voice messages are for the hardest days: they open when the latest check-in is "Really struggling" or lower. */
export const OPEN_AT_OR_BELOW = 10
const MAX_AUDIO_BYTES = 25 * 1024 * 1024
const MAX_OLD_VIDEO_BYTES = 200 * 1024 * 1024
const MAX_PROMPT = 200
const MAX_SENDS_PER_DAY = 10
const DAY_MS = 24 * 60 * 60 * 1000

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
    audioId: v.id('_storage'),
    prompt: v.optional(v.string()),
    /** Instead of the prompt, when it's locked for the receiver. The recording is locked too then. */
    sealed: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    if (args.toId === me || !(await areLinked(ctx, me, args.toId))) throw new Error('You can only send to your buddies')

    const file = await ctx.db.system.get('_storage', args.audioId)
    // Some phones label voice recordings as video/mp4 or video/webm (audio only); accept those too.
    const type = file?.contentType ?? ''
    const isMedia = type.startsWith('audio/') || type === 'video/mp4' || type === 'video/webm'
    const ok =
      args.sealed !== undefined
        ? await isSealedFile(ctx, args.audioId, MAX_AUDIO_BYTES)
        : isMedia && file !== null && file.size <= MAX_AUDIO_BYTES
    if (!ok) {
      if (file) await ctx.storage.delete(args.audioId)
      throw new Error('Recording could not be attached')
    }

    if (args.sealed !== undefined) checkSealed(args.sealed, MAX_PROMPT)

    const recent = await ctx.db
      .query('videoMessages')
      .withIndex('by_from', (q) => q.eq('fromId', me).gte('_creationTime', Date.now() - DAY_MS))
      .take(MAX_SENDS_PER_DAY)
    if (recent.length >= MAX_SENDS_PER_DAY) throw new Error("You've sent a lot today. Try again tomorrow.")

    const prompt = args.sealed === undefined ? args.prompt?.trim().slice(0, MAX_PROMPT) || undefined : undefined
    await ctx.db.insert('videoMessages', {
      fromId: me,
      toId: args.toId,
      videoId: args.audioId,
      kind: 'audio',
      prompt,
      sealed: args.sealed,
    })
    // "Support a buddy" is done for this week, wherever it was sent from.
    await creditSupport(ctx, me)
    return null
  },
})

/** My tapes, newest first. The recording URL is only included once opened. */
export const inbox = query({
  args: {},
  returns: v.object({
    canOpen: v.boolean(),
    reason: v.optional(v.union(v.literal('NO_RECENT_CHECKIN'), v.literal('FEELING_OKAY'))),
    cards: v.array(
      v.object({
        _id: v.id('videoMessages'),
        fromName: v.string(),
        sentAt: v.number(),
        opened: v.boolean(),
        prompt: v.optional(v.string()),
        // Locked: the prompt is in here, and the recording has to be opened with the receiver's key.
        sealed: v.optional(v.string()),
        kind: v.union(v.literal('video'), v.literal('audio')),
        mediaUrl: v.optional(v.string()),
      }),
    ),
  }),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return { canOpen: false, reason: 'NO_RECENT_CHECKIN' as const, cards: [] }
    const state = await openState(ctx, me, OPEN_AT_OR_BELOW)
    const rows = await ctx.db
      .query('videoMessages')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(50)
    const cards = await Promise.all(
      rows.map(async (m) => {
        const opened = m.openedAt !== undefined
        return {
          _id: m._id,
          fromName: await usernameOf(ctx, m.fromId),
          sentAt: m._creationTime,
          opened,
          prompt: m.prompt,
          sealed: opened ? m.sealed : undefined,
          kind: m.kind ?? ('video' as const),
          mediaUrl: opened ? ((await ctx.storage.getUrl(m.videoId)) ?? undefined) : undefined,
        }
      }),
    )
    return { canOpen: state.canOpen, reason: state.canOpen ? undefined : state.reason, cards }
  },
})

/** Only for installed apps not updated yet: the badge now uses support.openNow. */
export const unopenedCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return 0
    const rows = await ctx.db
      .query('videoMessages')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(50)
    return rows.filter((m) => m.openedAt === undefined).length
  },
})

export const open = mutation({
  args: { messageId: v.id('videoMessages') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const message = await ctx.db.get('videoMessages', args.messageId)
    if (!message || message.toId !== me || message.deletedAt !== undefined) throw new Error('Message not found')
    if (message.openedAt !== undefined) return null
    const state = await openState(ctx, me, OPEN_AT_OR_BELOW)
    if (!state.canOpen) throw new Error('Voice messages open at your hardest moments')
    await ctx.db.patch('videoMessages', message._id, { openedAt: Date.now() })
    return null
  },
})

/** Swap a message I've opened for its locked version, made on my phone. The readable one is deleted. */
export const lock = mutation({
  args: { messageId: v.id('videoMessages'), sealed: v.string(), mediaId: v.id('_storage') },
  returns: v.null(),
  handler: async (ctx, { messageId, sealed, mediaId }) => {
    const me = await requireUser(ctx)
    const message = await ctx.db.get('videoMessages', messageId)
    if (!message || message.toId !== me || message.openedAt === undefined || message.deletedAt !== undefined)
      throw new Error('Message not found')
    if (message.sealed !== undefined) return null
    checkSealed(sealed, MAX_PROMPT)
    // Older messages are videos, and could be larger than a recording may be now.
    if (!(await isSealedFile(ctx, mediaId, MAX_OLD_VIDEO_BYTES))) throw new Error('Recording could not be attached')
    await ctx.db.patch('videoMessages', messageId, { sealed, videoId: mediaId, prompt: undefined })
    await deleteFile(ctx, message.videoId)
    return null
  },
})

/** Delete a message I've opened, with its recording, for good. */
export const remove = mutation({
  args: { messageId: v.id('videoMessages') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const message = await ctx.db.get('videoMessages', args.messageId)
    if (!message || message.toId !== me || message.openedAt === undefined) throw new Error('Message not found')
    if (message.deletedAt !== undefined) return null
    await deleteFile(ctx, message.videoId)
    await ctx.db.patch('videoMessages', message._id, { deletedAt: Date.now(), prompt: undefined, sealed: undefined })
    return null
  },
})

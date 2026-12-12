import { paginationOptsValidator, paginationResultValidator } from 'convex/server'
import { type Infer, v } from 'convex/values'
import { internal } from './_generated/api'
import { action, internalMutation, mutation, query } from './_generated/server'
import { requireUser } from './lib'
import { parseYouTubeId } from './youtube'

const MAX_SHARES_PER_DAY = 20
const DAY_MS = 24 * 60 * 60 * 1000

const addResult = v.union(
  v.object({ ok: v.literal(true), title: v.string(), youtubeId: v.string() }),
  v.object({
    ok: v.literal(false),
    reason: v.union(
      v.literal('INVALID_LINK'),
      v.literal('UNAVAILABLE'),
      v.literal('ALREADY_SHARED'),
      v.literal('TOO_MANY'),
    ),
  }),
)
type AddResult = Infer<typeof addResult>

/**
 * Share a funny YouTube video with everyone. Checks with YouTube that the
 * video exists, is public and can be embedded, and gets its title.
 */
export const share = action({
  args: { url: v.string() },
  returns: addResult,
  handler: async (ctx, args): Promise<AddResult> => {
    const youtubeId = parseYouTubeId(args.url)
    if (!youtubeId) return { ok: false as const, reason: 'INVALID_LINK' as const }

    const oembed = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${youtubeId}`,
    )}`
    const res = await fetch(oembed)
    if (!res.ok) return { ok: false as const, reason: 'UNAVAILABLE' as const }
    const data = (await res.json()) as { title?: unknown }
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 200) : 'Funny video'

    return await ctx.runMutation(internal.videos.insert, { youtubeId, title })
  },
})

export const insert = internalMutation({
  args: { youtubeId: v.string(), title: v.string() },
  returns: addResult,
  handler: async (ctx, args) => {
    // Runs with the caller's identity (called from the `share` action).
    const me = await requireUser(ctx)
    const existing = await ctx.db
      .query('funnyVideos')
      .withIndex('by_youtube_id', (q) => q.eq('youtubeId', args.youtubeId))
      .first()
    if (existing) return { ok: false as const, reason: 'ALREADY_SHARED' as const }

    const recent = await ctx.db
      .query('funnyVideos')
      .withIndex('by_added_by', (q) => q.eq('addedBy', me).gte('_creationTime', Date.now() - DAY_MS))
      .take(MAX_SHARES_PER_DAY)
    if (recent.length >= MAX_SHARES_PER_DAY) return { ok: false as const, reason: 'TOO_MANY' as const }

    await ctx.db.insert('funnyVideos', { youtubeId: args.youtubeId, title: args.title, addedBy: me })
    return { ok: true as const, title: args.title, youtubeId: args.youtubeId }
  },
})

const feedItem = v.object({
  _id: v.id('funnyVideos'),
  youtubeId: v.string(),
  title: v.string(),
})

/** The feed, newest first, without videos the user marked "not funny anymore". */
export const feed = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(feedItem),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const result = await ctx.db.query('funnyVideos').order('desc').paginate(args.paginationOpts)
    const page = []
    for (const video of result.page) {
      const hidden = await ctx.db
        .query('hiddenVideos')
        .withIndex('by_user_and_video', (q) => q.eq('userId', me).eq('videoId', video._id))
        .first()
      if (!hidden) page.push({ _id: video._id, youtubeId: video.youtubeId, title: video.title })
    }
    return { ...result, page }
  },
})

/** "Not funny anymore": never show this video to me again. */
export const hide = mutation({
  args: { videoId: v.id('funnyVideos') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const existing = await ctx.db
      .query('hiddenVideos')
      .withIndex('by_user_and_video', (q) => q.eq('userId', me).eq('videoId', args.videoId))
      .first()
    if (!existing) await ctx.db.insert('hiddenVideos', { userId: me, videoId: args.videoId })
    return null
  },
})

/** Videos I've shared, newest first. */
export const mine = query({
  args: {},
  returns: v.array(feedItem),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const videos = await ctx.db
      .query('funnyVideos')
      .withIndex('by_added_by', (q) => q.eq('addedBy', me))
      .order('desc')
      .take(20)
    return videos.map(({ _id, youtubeId, title }) => ({ _id, youtubeId, title }))
  },
})

/** Remove a video I shared (for everyone). */
export const remove = mutation({
  args: { videoId: v.id('funnyVideos') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const video = await ctx.db.get('funnyVideos', args.videoId)
    if (!video || video.addedBy !== me) throw new Error('Video not found')
    await ctx.db.delete('funnyVideos', video._id)
    return null
  },
})

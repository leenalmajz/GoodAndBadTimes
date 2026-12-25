import { paginationOptsValidator, paginationResultValidator } from 'convex/server'
import { type Infer, v } from 'convex/values'
import { components, internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { action, internalAction, internalMutation, internalQuery, mutation, query } from './_generated/server'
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

/** YouTube serves /shorts/<id> for a Short and redirects it to /watch for a regular video. */
async function isYouTubeShort(youtubeId: string): Promise<boolean> {
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${youtubeId}`, { method: 'HEAD' })
    return res.ok && new URL(res.url).pathname.startsWith('/shorts/')
  } catch {
    return false
  }
}

/** Throws when signed out (actions can't check it directly). */
export const signedIn = internalQuery({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireUser(ctx)
    return null
  },
})

/**
 * Share a funny YouTube video with everyone. Checks with YouTube that the
 * video exists, is public and can be embedded, and gets its title.
 */
export const share = action({
  args: { url: v.string() },
  returns: addResult,
  handler: async (ctx, args): Promise<AddResult> => {
    await ctx.runQuery(internal.videos.signedIn, {})
    const youtubeId = parseYouTubeId(args.url)
    if (!youtubeId) return { ok: false as const, reason: 'INVALID_LINK' as const }

    const oembed = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${youtubeId}`,
    )}`
    const res = await fetch(oembed)
    if (!res.ok) return { ok: false as const, reason: 'UNAVAILABLE' as const }
    const data = (await res.json()) as { title?: unknown }
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 200) : 'Funny video'

    const isShort = await isYouTubeShort(youtubeId)
    return await ctx.runMutation(internal.videos.insert, { youtubeId, title, isShort })
  },
})

export const insert = internalMutation({
  args: { youtubeId: v.string(), title: v.string(), isShort: v.boolean() },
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

    await ctx.db.insert('funnyVideos', {
      youtubeId: args.youtubeId,
      title: args.title,
      addedBy: me,
      isShort: args.isShort,
    })
    return { ok: true as const, title: args.title, youtubeId: args.youtubeId }
  },
})

const feedItem = v.object({
  _id: v.id('funnyVideos'),
  youtubeId: v.string(),
  title: v.string(),
  isShort: v.boolean(),
})

/** Older app versions page through the feed newest first. Kept so they keep working. */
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
      if (!hidden) page.push(toFeedItem(video))
    }
    return { ...result, page }
  },
})

function toFeedItem(video: Doc<'funnyVideos'>) {
  return { _id: video._id, youtubeId: video.youtubeId, title: video.title, isShort: video.isShort === true }
}

const FEED_LIMIT = 300

const allItem = v.object({
  _id: v.id('funnyVideos'),
  youtubeId: v.string(),
  title: v.string(),
  isShort: v.boolean(),
  watched: v.boolean(),
})

/**
 * Every video in the feed, without the ones the user marked "not funny anymore".
 * The app shuffles them (ones already watched go last), so each visit shows a new order.
 */
export const all = query({
  args: {},
  returns: v.array(allItem),
  handler: async (ctx) => {
    const me = await requireUser(ctx)
    const hiddenRows = await ctx.db
      .query('hiddenVideos')
      .withIndex('by_user_and_video', (q) => q.eq('userId', me))
      .take(FEED_LIMIT)
    const hidden = new Set(hiddenRows.map((h) => h.videoId))
    const watchedRows = await ctx.db
      .query('watchedVideos')
      .withIndex('by_user_and_video', (q) => q.eq('userId', me))
      .take(FEED_LIMIT)
    const watched = new Set(watchedRows.map((w) => w.videoId))
    const videos = await ctx.db.query('funnyVideos').order('desc').take(FEED_LIMIT)
    return videos
      .filter((video) => !hidden.has(video._id))
      .map((video) => ({ ...toFeedItem(video), watched: watched.has(video._id) }))
  },
})

/** Watched for 20 seconds: show it after the ones I haven't seen. */
export const markWatched = mutation({
  args: { videoId: v.id('funnyVideos') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const existing = await ctx.db
      .query('watchedVideos')
      .withIndex('by_user_and_video', (q) => q.eq('userId', me).eq('videoId', args.videoId))
      .first()
    if (!existing) await ctx.db.insert('watchedVideos', { userId: me, videoId: args.videoId })
    return null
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
    return videos.map(toFeedItem)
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

/** Key & Peele sketches and classic viral videos, checked with YouTube's oEmbed on 2026-12-14. */
const SEED_VIDEOS: { youtubeId: string; title: string }[] = [
  { youtubeId: 'Dd7FixvoKBw', title: 'Substitute Teacher - Key & Peele' },
  { youtubeId: 'gODZzSOelss', title: 'Key & Peele - East/West College Bowl' },
  { youtubeId: 'naleynXS7yo', title: 'Key & Peele - Text Message Confusion' },
  { youtubeId: '-qv7k2_lc0M', title: "Key & Peele - Obama's Anger Translator - Meet Luther" },
  { youtubeId: '4k-Dd71CqnM', title: 'Key & Peele - Aerobics Meltdown' },
  { youtubeId: 'CoFjr3pgjCg', title: 'All-Time Most Watched Sketches - Key & Peele' },
  { youtubeId: 'fZ3R0H318HE', title: 'Most Viewed Sketches (Part 1) - Key & Peele' },
  { youtubeId: 'GYf0xl0RwbA', title: 'Most Viewed Sketches (Part 2) - Key & Peele' },
  { youtubeId: 'HBFMysfLlJU', title: 'Most Watched of 2021 - Key & Peele' },
  { youtubeId: 'Ln6wZHDFDtg', title: 'Most Watched of 2022 - Key & Peele' },
  { youtubeId: '8yiKMVG3TNw', title: 'Top 5 Football Sketches - Key & Peele' },
  { youtubeId: '7whqVDLieRs', title: 'Wildest Murder Sketches - Key & Peele' },
  { youtubeId: '_OBlgSz8sSM', title: 'Charlie bit my finger - again!' },
  { youtubeId: 'dMH0bHeiRNg', title: 'Evolution of Dance' },
  { youtubeId: 'txqiwrbYGrs', title: 'David After Dentist' },
  { youtubeId: 'nGeKSiCQkPw', title: 'Ultimate Dog Tease' },
  { youtubeId: '93hq0YU3Gqk', title: 'Sneezing Baby Panda' },
  { youtubeId: 'X21mJh6j9i4', title: 'Never say no to Panda!' },
  { youtubeId: '_JmA2ClUvUY', title: 'Talking Twin Babies' },
  { youtubeId: '3GRSbr0EYYU', title: 'Fenton! (Jesus Christ in Richmond Park)' },
  { youtubeId: 'OQSNhk5ICTI', title: 'Double Rainbow' },
  { youtubeId: 'U9t-slLl30E', title: 'SEAGULLS! (Stop It Now) - Bad Lip Reading' },
  { youtubeId: 'jofNR_WkoCE', title: 'Ylvis - The Fox (What Does The Fox Say?)' },
  { youtubeId: 'q6EoRBvdVPQ', title: 'Yee' },
  { youtubeId: 'J---aiyznGQ', title: 'Keyboard Cat! - The Original' },
  { youtubeId: 'hFZFjoX2cGg', title: 'Backyard Squirrel Maze 1.0 - Ninja Warrior Course' },
  { youtubeId: 'epUk3T2Kfno', title: 'Otters holding hands' },
]

/**
 * Add the starter funny videos to the feed, shared by `username`. Skips any already in the feed.
 * Run with `npx convex run videos:seed '{"username":"Leen"}'` (add `--prod` for production).
 */
export const seed = internalMutation({
  args: { username: v.string() },
  returns: v.object({ added: v.number(), skipped: v.number() }),
  handler: async (ctx, args) => {
    const found = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: args.username })
    const userId = found ? ctx.db.normalizeId('users', found) : null
    if (!userId) throw new Error(`No user called ${args.username}`)
    let added = 0
    let skipped = 0
    for (const video of SEED_VIDEOS) {
      const existing = await ctx.db
        .query('funnyVideos')
        .withIndex('by_youtube_id', (q) => q.eq('youtubeId', video.youtubeId))
        .first()
      if (existing) {
        skipped++
        continue
      }
      await ctx.db.insert('funnyVideos', { ...video, addedBy: userId, isShort: false })
      added++
    }
    return { added, skipped }
  },
})

export const unchecked = internalQuery({
  args: {},
  returns: v.array(v.object({ _id: v.id('funnyVideos'), youtubeId: v.string() })),
  handler: async (ctx) => {
    const videos = await ctx.db.query('funnyVideos').take(FEED_LIMIT)
    return videos.filter((video) => video.isShort === undefined).map(({ _id, youtubeId }) => ({ _id, youtubeId }))
  },
})

export const setIsShort = internalMutation({
  args: { videoId: v.id('funnyVideos'), isShort: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch('funnyVideos', args.videoId, { isShort: args.isShort })
    return null
  },
})

/** Check with YouTube which already-shared videos are Shorts. Run once: `npx convex run videos:markShorts`. */
export const markShorts = internalAction({
  args: {},
  returns: v.object({ shorts: v.number(), videos: v.number() }),
  handler: async (ctx): Promise<{ shorts: number; videos: number }> => {
    const videos: { _id: Id<'funnyVideos'>; youtubeId: string }[] = await ctx.runQuery(internal.videos.unchecked, {})
    let shorts = 0
    for (const video of videos) {
      const isShort = await isYouTubeShort(video.youtubeId)
      if (isShort) shorts++
      await ctx.runMutation(internal.videos.setIsShort, { videoId: video._id, isShort })
    }
    return { shorts, videos: videos.length - shorts }
  },
})

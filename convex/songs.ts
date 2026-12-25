import { v } from 'convex/values'
import { internal } from './_generated/api'
import { action, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { areLinked, characterOf, requireUser, usernameOf } from './lib'

const MAX_NOTE = 140
const MAX_SENDS_PER_DAY = 40
const DAY_MS = 24 * 60 * 60 * 1000

const spotifyType = v.union(v.literal('track'), v.literal('album'), v.literal('playlist'), v.literal('episode'))
type SpotifyType = 'track' | 'album' | 'playlist' | 'episode'
type Song = { spotifyType: SpotifyType; spotifyId: string; title?: string; imageUrl?: string }

const songView = v.object({
  _id: v.id('songs'),
  fromId: v.id('users'),
  fromName: v.string(),
  fromCharacter: v.number(),
  spotifyType,
  spotifyId: v.string(),
  title: v.optional(v.string()),
  imageUrl: v.optional(v.string()),
  note: v.optional(v.string()),
  sentAt: v.number(),
})

/** Finds open.spotify.com/track/ID (or album, playlist, episode) or spotify:track:ID in shared text. */
function findSpotify(text: string): { spotifyType: SpotifyType; spotifyId: string } | null {
  const m =
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(track|album|playlist|episode)\/([A-Za-z0-9]{22})/i.exec(text) ??
    /spotify:(track|album|playlist|episode):([A-Za-z0-9]{22})/i.exec(text)
  return m ? { spotifyType: m[1].toLowerCase() as SpotifyType, spotifyId: m[2] } : null
}

/** Spotify's app shares short spotify.link URLs: follow them to the real one. */
async function resolve(text: string): Promise<Song | null> {
  let found = findSpotify(text)
  if (!found) {
    const short = /https:\/\/(?:spotify\.link|spotify\.app\.link)\/[A-Za-z0-9_-]+/i.exec(text)?.[0]
    if (!short) return null
    try {
      const res = await fetch(short, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PurpleCorn/1.0)' } })
      found = findSpotify(res.url) ?? findSpotify((await res.text()).slice(0, 200_000))
    } catch {
      return null
    }
    if (!found) return null
  }
  const song: Song = { ...found }
  try {
    const url = `https://open.spotify.com/${found.spotifyType}/${found.spotifyId}`
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`)
    if (res.ok) {
      const data = (await res.json()) as { title?: unknown; thumbnail_url?: unknown }
      if (typeof data.title === 'string') song.title = data.title.slice(0, 200)
      if (
        typeof data.thumbnail_url === 'string' &&
        /^https:\/\/[a-z0-9.-]+\.(scdn\.co|spotifycdn\.com)\//i.test(data.thumbnail_url)
      ) {
        song.imageUrl = data.thumbnail_url
      }
    }
  } catch {
    // The song still works without its title and cover.
  }
  return song
}

/** The caller's user id (actions can't read it directly). Throws when signed out. */
export const signedIn = internalQuery({
  args: {},
  returns: v.id('users'),
  handler: async (ctx) => await requireUser(ctx),
})

/** Look up a pasted Spotify link, to show the song before sending it. */
export const preview = action({
  args: { link: v.string() },
  returns: v.union(
    v.null(),
    v.object({ spotifyType, spotifyId: v.string(), title: v.optional(v.string()), imageUrl: v.optional(v.string()) }),
  ),
  handler: async (ctx, args) => {
    await ctx.runQuery(internal.songs.signedIn, {})
    return await resolve(args.link.slice(0, 2000))
  },
})

/** Send a buddy a song from Spotify. They get a notification and hear it the next time they open the app. */
export const send = action({
  args: { toId: v.id('users'), link: v.string(), note: v.optional(v.string()) },
  returns: v.union(v.object({ ok: v.literal(true) }), v.object({ ok: v.literal(false), reason: v.literal('NOT_SPOTIFY') })),
  handler: async (ctx, args): Promise<{ ok: true } | { ok: false; reason: 'NOT_SPOTIFY' }> => {
    const me = await ctx.runQuery(internal.songs.signedIn, {})
    const song = await resolve(args.link.slice(0, 2000))
    if (!song) return { ok: false, reason: 'NOT_SPOTIFY' }
    await ctx.runMutation(internal.songs.record, { fromId: me, toId: args.toId, note: args.note, ...song })
    return { ok: true }
  },
})

export const record = internalMutation({
  args: {
    fromId: v.id('users'),
    toId: v.id('users'),
    spotifyType,
    spotifyId: v.string(),
    title: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const note = args.note?.trim() || undefined
    if (note && note.length > MAX_NOTE) throw new Error('Message is too long')
    if (args.toId === args.fromId || !(await areLinked(ctx, args.fromId, args.toId))) {
      throw new Error('You can only send songs to your buddies')
    }
    const recent = await ctx.db
      .query('songs')
      .withIndex('by_from', (q) => q.eq('fromId', args.fromId).gte('_creationTime', Date.now() - DAY_MS))
      .take(MAX_SENDS_PER_DAY)
    if (recent.length >= MAX_SENDS_PER_DAY) throw new Error("That's a lot of songs today 🎵 Try again tomorrow.")

    await ctx.db.insert('songs', { ...args, note })
    const from = await usernameOf(ctx, args.fromId)
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
      userId: args.toId,
      title: `🎵 ${from} sent you a song`,
      body:
        note ?? (args.title ? `“${args.title}”. Open Purple Corn to listen together.` : 'Open Purple Corn to listen together.'),
      tag: 'song',
    })
    return null
  },
})

/** Songs I haven't opened yet, oldest first. */
export const unseen = query({
  args: {},
  returns: v.array(songView),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('songs')
      .withIndex('by_to_and_seen', (q) => q.eq('toId', me).eq('seenAt', undefined))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .take(20)
    return await Promise.all(
      rows.map(async ({ seenAt: _seen, deletedAt: _deleted, toId: _to, _creationTime, ...s }) => ({
        ...s,
        fromName: await usernameOf(ctx, s.fromId),
        fromCharacter: await characterOf(ctx, s.fromId),
        sentAt: _creationTime,
      })),
    )
  },
})

/** Every song sent to me, newest first, to listen again. */
export const received = query({
  args: {},
  returns: v.array(songView),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('songs')
      .withIndex('by_to', (q) => q.eq('toId', me))
      .filter((q) => q.eq(q.field('deletedAt'), undefined))
      .order('desc')
      .take(50)
    return await Promise.all(
      rows.map(async ({ seenAt: _seen, deletedAt: _deleted, toId: _to, _creationTime, ...s }) => ({
        ...s,
        fromName: await usernameOf(ctx, s.fromId),
        fromCharacter: await characterOf(ctx, s.fromId),
        sentAt: _creationTime,
      })),
    )
  },
})

export const markSeen = mutation({
  args: { songId: v.id('songs') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const song = await ctx.db.get('songs', args.songId)
    if (!song || song.toId !== me) throw new Error('Song not found')
    if (song.seenAt === undefined) await ctx.db.patch('songs', song._id, { seenAt: Date.now() })
    return null
  },
})

/** My recently sent songs, and whether they've been heard yet. */
export const sent = query({
  args: {},
  returns: v.array(v.object({ _id: v.id('songs'), toName: v.string(), title: v.optional(v.string()), heard: v.boolean() })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('songs')
      .withIndex('by_from', (q) => q.eq('fromId', me))
      .order('desc')
      .take(5)
    return await Promise.all(
      rows.map(async (s) => ({
        _id: s._id,
        toName: await usernameOf(ctx, s.toId),
        title: s.title,
        heard: s.seenAt !== undefined,
      })),
    )
  },
})

/** Delete a song I was sent. The sender still sees that they sent it. */
export const remove = mutation({
  args: { songId: v.id('songs') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const song = await ctx.db.get('songs', args.songId)
    if (!song || song.toId !== me) throw new Error('Song not found')
    if (song.deletedAt !== undefined) return null
    await ctx.db.patch('songs', song._id, { deletedAt: Date.now(), seenAt: song.seenAt ?? Date.now(), note: undefined })
    return null
  },
})

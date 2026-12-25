import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { areLinked, requireUser } from './lib'

/**
 * Private things (journal, notes, voice messages, postcards) are locked on the phone, for one person's public
 * key, before they get here (src/lib/seal.ts). This table only has public keys, and private keys wrapped with a code
 * the server never sees, so nothing here, and nobody with access to the database, can open them.
 */

/** Room for a wrapped P-256 key, and no more. */
const MAX_WRAPPED = 400
const PUBLIC_KEY_LENGTH = 88
/** Someone who lost their code can start again, but not endlessly. */
const MAX_LOCKS = 10

/** My locks, newest first. New things use the newest; older ones still open what was locked with them. */
export const mine = query({
  args: {},
  returns: v.array(v.object({ publicKey: v.string(), wrapped: v.string() })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const rows = await ctx.db
      .query('locks')
      .withIndex('by_user', (q) => q.eq('userId', me))
      .order('desc')
      .take(MAX_LOCKS)
    return rows.map(({ publicKey, wrapped }) => ({ publicKey, wrapped }))
  },
})

/** Turn on my lock, or start again with a new code. */
export const create = mutation({
  args: { publicKey: v.string(), wrapped: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    if (args.publicKey.length !== PUBLIC_KEY_LENGTH || args.wrapped.length > MAX_WRAPPED) throw new Error('Bad lock')
    const rows = await ctx.db
      .query('locks')
      .withIndex('by_user', (q) => q.eq('userId', me))
      .take(MAX_LOCKS)
    if (rows.length >= MAX_LOCKS) throw new Error('Too many locks')
    // Sent twice after a lost connection.
    if (rows.some((r) => r.publicKey === args.publicKey)) return null
    await ctx.db.insert('locks', { userId: me, ...args })
    return null
  },
})

/** The public key to lock something with for a buddy, or null while they haven't turned theirs on. */
export const keyFor = query({
  args: { userId: v.id('users') },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null || !(await areLinked(ctx, me, args.userId))) return null
    const row = await ctx.db
      .query('locks')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))
      .order('desc')
      .first()
    return row?.publicKey ?? null
  },
})

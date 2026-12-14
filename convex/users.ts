import { v } from 'convex/values'
import { components } from './_generated/api'
import { internalMutation, query } from './_generated/server'
import { getAuthUserId } from '@convex-dev/auth/server'
import { characterOf } from './lib'

const CHARACTER_COUNT = 6

export const createUser = internalMutation({
  args: {
    method: v.object({ name: v.literal('usernamePasskey'), profile: v.object({}) }),
  },
  returns: v.id('users'),
  handler: async (ctx) => {
    return await ctx.db.insert('users', {})
  },
})

/** The signed-in user's username, or null when signed out. */
export const me = query({
  args: {},
  returns: v.union(v.null(), v.object({ username: v.union(v.string(), v.null()), character: v.number() })),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId })
    return { username: username ?? null, character: await characterOf(ctx, userId) }
  },
})

/** Give someone a character, by username. Run from the dashboard or `npx convex run users:setCharacter`. */
export const setCharacter = internalMutation({
  args: { username: v.string(), character: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.character) || args.character < 1 || args.character > CHARACTER_COUNT) {
      throw new Error(`Character must be 1 to ${CHARACTER_COUNT}`)
    }
    const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: args.username })
    if (!userId) throw new Error(`No user called ${args.username}`)
    const id = ctx.db.normalizeId('users', userId)
    if (!id) throw new Error(`No user called ${args.username}`)
    await ctx.db.patch('users', id, { character: args.character })
    return null
  },
})

/**
 * Make someone an admin (role 'admin'), or take it away (role null), by username.
 * Run `npx convex run users:setRole '{"username":"Leen","role":"admin"}'` (add `--prod` for production).
 */
export const setRole = internalMutation({
  args: { username: v.string(), role: v.union(v.literal('admin'), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: args.username })
    const id = userId ? ctx.db.normalizeId('users', userId) : null
    if (!id) throw new Error(`No user called ${args.username}`)
    await ctx.db.patch('users', id, { role: args.role ?? undefined })
    return null
  },
})

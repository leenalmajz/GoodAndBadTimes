import { v } from 'convex/values'
import { components } from './_generated/api'
import { internalMutation, mutation, query } from './_generated/server'
import { getAuthUserId } from '@convex-dev/auth/server'
import { DEFAULT_GOAL_REMINDER } from './goals'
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
  returns: v.union(
    v.null(),
    v.object({
      username: v.union(v.string(), v.null()),
      character: v.number(),
      // False until a new user picks their character (shown before their first check-in).
      hasCharacter: v.boolean(),
      checkInReminders: v.boolean(),
      journalReminder: v.boolean(),
      goalReminder: v.object({ on: v.boolean(), minute: v.number() }),
      timeZone: v.union(v.string(), v.null()),
      // What the character wears from the store (convex/boardSquares.ts), or null.
      accessory: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId })
    const user = await ctx.db.get('users', userId)
    // Just deleted, and this device isn't signed out yet.
    if (!user) return null
    return {
      username: username ?? null,
      character: await characterOf(ctx, userId),
      hasCharacter: user.character !== undefined,
      checkInReminders: user.checkInReminders === true,
      journalReminder: user.journalReminder === true,
      goalReminder: { on: user.goalReminderOn === true, minute: user.goalReminderMinute ?? DEFAULT_GOAL_REMINDER },
      timeZone: user.timeZone ?? null,
      accessory: user.accessory ?? null,
    }
  },
})

/** Turn the 21:00 journal reminder on or off, in the user's own time zone. */
export const setJournalReminder = mutation({
  args: { on: v.boolean(), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    await ctx.db.patch('users', userId, { journalReminder: args.on || undefined, timeZone: args.timeZone })
    return null
  },
})

/** Turn the 3-a-day check-in reminders on or off. The time zone keeps them at the user's own 9:00, 14:00 and 20:00. */
export const setCheckInReminders = mutation({
  args: { on: v.boolean(), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    await ctx.db.patch('users', userId, { checkInReminders: args.on || undefined, timeZone: args.timeZone })
    return null
  },
})

/** A new user picks their character, once. After that it can only be changed with setCharacter. */
export const chooseCharacter = mutation({
  args: { character: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (!Number.isInteger(args.character) || args.character < 1 || args.character > CHARACTER_COUNT) {
      throw new Error(`Character must be 1 to ${CHARACTER_COUNT}`)
    }
    const user = await ctx.db.get('users', userId)
    if (!user) throw new Error('Not signed in')
    if (user.character !== undefined) return null
    await ctx.db.patch('users', userId, { character: args.character })
    return null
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

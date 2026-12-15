import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { type MutationCtx, mutation, query } from './_generated/server'
import { shopItem } from './boardSquares'
import { characterOf } from './lib'

/** The three kernels a day can score, one each. */
export const DAILY_REASONS = ['goals', 'wake', 'checkin'] as const
export type DailyReason = (typeof DAILY_REASONS)[number]

type Reason = Doc<'kernelLedger'>['reason']

/**
 * Give kernels once per `key` (e.g. "goals:20437"): a second call with the same key does nothing.
 * Returns whether they were given.
 */
export async function award(
  ctx: MutationCtx,
  userId: Id<'users'>,
  { key, reason, amount, day }: { key: string; reason: Reason; amount: number; day?: number },
) {
  const existing = await ctx.db
    .query('kernelLedger')
    .withIndex('by_user_and_key', (q) => q.eq('userId', userId).eq('key', key))
    .first()
  if (existing) return false
  await ctx.db.insert('kernelLedger', { userId, key, reason, amount, day })
  const user = await ctx.db.get('users', userId)
  await ctx.db.patch('users', userId, { kernels: (user?.kernels ?? 0) + amount })
  return true
}

/** The corn shop: my kernels, what I own and what I'm wearing. */
export const shop = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      kernels: v.number(),
      owned: v.array(v.string()),
      wearing: v.union(v.string(), v.null()),
      character: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const user = await ctx.db.get('users', userId)
    return {
      kernels: user?.kernels ?? 0,
      owned: ownedOf(user),
      wearing: user?.accessory ?? null,
      character: await characterOf(ctx, userId),
    }
  },
})

/** Outfits someone owns. One they were already wearing (unlocked before the shop) counts as theirs. */
export function ownedOf(user: Doc<'users'> | null): string[] {
  const owned = user?.ownedAccessories ?? []
  return user?.accessory && !owned.includes(user.accessory) ? [...owned, user.accessory] : owned
}

/** Buy an outfit with kernels, and put it on. */
export const buy = mutation({
  args: { id: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const item = shopItem(args.id)
    if (!item) throw new Error('Not in the shop')
    const user = await ctx.db.get('users', userId)
    const owned = ownedOf(user)
    if (owned.includes(item.id)) throw new Error('You already have it')
    const kernels = user?.kernels ?? 0
    if (kernels < item.price) throw new Error(`You need ${item.price - kernels} more kernels`)
    await ctx.db.insert('kernelLedger', { userId, key: `buy:${item.id}`, reason: 'buy', amount: -item.price })
    await ctx.db.patch('users', userId, {
      kernels: kernels - item.price,
      ownedAccessories: [...owned, item.id],
      accessory: item.id,
    })
    return null
  },
})

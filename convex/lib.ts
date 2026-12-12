import { getAuthUserId } from '@convex-dev/auth/server'
import { components } from './_generated/api'
import type { Id } from './_generated/dataModel'
import type { QueryCtx } from './_generated/server'

export async function requireUser(ctx: QueryCtx): Promise<Id<'users'>> {
  const userId = await getAuthUserId(ctx)
  if (userId === null) throw new Error('Not signed in')
  return userId
}

export async function usernameOf(ctx: QueryCtx, userId: Id<'users'>): Promise<string> {
  const name = await ctx.runQuery(components.authUsername.public.getUsername, { userId })
  return name ?? 'Someone'
}

/** Accepted buddies of a user (the people their alerts go to). */
export async function acceptedBuddies(ctx: QueryCtx, ownerId: Id<'users'>): Promise<Id<'users'>[]> {
  const links = await ctx.db
    .query('buddyLinks')
    .withIndex('by_owner', (q) => q.eq('ownerId', ownerId))
    .take(MAX_BUDDIES)
  return links.filter((l) => l.status === 'accepted').map((l) => l.buddyId)
}

export async function isAcceptedBuddy(
  ctx: QueryCtx,
  ownerId: Id<'users'>,
  buddyId: Id<'users'>,
): Promise<boolean> {
  const link = await ctx.db
    .query('buddyLinks')
    .withIndex('by_owner_and_buddy', (q) => q.eq('ownerId', ownerId).eq('buddyId', buddyId))
    .unique()
  return link?.status === 'accepted'
}

export const MAX_BUDDIES = 5
export const SOS_WINDOW_MS = 4 * 60 * 60 * 1000

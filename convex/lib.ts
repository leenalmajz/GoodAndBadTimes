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

/** Linked in either direction with an accepted buddy link. */
export async function areLinked(ctx: QueryCtx, a: Id<'users'>, b: Id<'users'>): Promise<boolean> {
  for (const [ownerId, buddyId] of [
    [a, b],
    [b, a],
  ]) {
    const link = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner_and_buddy', (q) => q.eq('ownerId', ownerId).eq('buddyId', buddyId))
      .unique()
    if (link?.status === 'accepted') return true
  }
  return false
}

const RECENT_CHECKIN_MS = 6 * 60 * 60 * 1000

export type LockReason = 'NO_RECENT_CHECKIN' | 'FEELING_OKAY'
export type OpenState = { canOpen: true } | { canOpen: false; reason: LockReason }

/**
 * Saved-for-hard-moments content (postcards, video messages) opens only when
 * the latest check-in is recent and its score is below the threshold.
 */
export async function openState(ctx: QueryCtx, me: Id<'users'>, belowScore: number): Promise<OpenState> {
  const latest = await ctx.db
    .query('moodLogs')
    .withIndex('by_user', (q) => q.eq('userId', me))
    .order('desc')
    .first()
  if (!latest || latest._creationTime < Date.now() - RECENT_CHECKIN_MS) {
    return { canOpen: false, reason: 'NO_RECENT_CHECKIN' }
  }
  return latest.score < belowScore ? { canOpen: true } : { canOpen: false, reason: 'FEELING_OKAY' }
}

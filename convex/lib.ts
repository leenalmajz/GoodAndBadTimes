import { getAuthUserId } from '@convex-dev/auth/server'
import { components } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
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

/** Which character draws this person (1 when none was given). */
export async function characterOf(ctx: QueryCtx, userId: Id<'users'>): Promise<number> {
  const user = await ctx.db.get('users', userId)
  return user?.character ?? 1
}

/** Does this link give `holder` the emergency rights of the other person in it? */
function grantsTo(link: Doc<'buddyLinks'>, holder: Id<'users'>): boolean {
  if (link.status !== 'accepted') return false
  if (link.buddyId === holder) return link.ownerGrants !== false
  if (link.ownerId === holder) return link.buddyGrants === true
  return false
}

/** Everyone a user is connected to, in either direction (pending included). */
export async function linksOf(ctx: QueryCtx, userId: Id<'users'>): Promise<Doc<'buddyLinks'>[]> {
  const asOwner = await ctx.db
    .query('buddyLinks')
    .withIndex('by_owner', (q) => q.eq('ownerId', userId))
    .take(MAX_LINK_SCAN)
  const asBuddy = await ctx.db
    .query('buddyLinks')
    .withIndex('by_buddy', (q) => q.eq('buddyId', userId))
    .take(MAX_LINK_SCAN)
  return [...asOwner, ...asBuddy]
}

/** The buddies a user has given emergency rights to: they get the SOS and hard-days alerts. */
export async function emergencyContacts(ctx: QueryCtx, userId: Id<'users'>): Promise<Id<'users'>[]> {
  const links = await linksOf(ctx, userId)
  return links.flatMap((l) => {
    const other = l.ownerId === userId ? l.buddyId : l.ownerId
    return grantsTo(l, other) ? [other] : []
  })
}

/** Has `person` given `holder` emergency rights? */
export async function hasEmergencyRights(ctx: QueryCtx, person: Id<'users'>, holder: Id<'users'>): Promise<boolean> {
  for (const [ownerId, buddyId] of [
    [person, holder],
    [holder, person],
  ]) {
    const link = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner_and_buddy', (q) => q.eq('ownerId', ownerId).eq('buddyId', buddyId))
      .unique()
    if (link && grantsTo(link, holder)) return true
  }
  return false
}

/** The people whose emergency rights a user holds. */
export async function emergencyRightsHeld(ctx: QueryCtx, holder: Id<'users'>): Promise<Id<'users'>[]> {
  const links = await linksOf(ctx, holder)
  return links.flatMap((l) => (grantsTo(l, holder) ? [l.ownerId === holder ? l.buddyId : l.ownerId] : []))
}

export const MAX_BUDDIES = 20
const MAX_LINK_SCAN = 50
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

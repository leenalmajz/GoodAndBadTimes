import { getAuthUserId } from '@convex-dev/auth/server'
import { components } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import type { MutationCtx, QueryCtx } from './_generated/server'

/** Delete a stored file, if it's still there. */
export async function deleteFile(ctx: MutationCtx, id: Id<'_storage'>) {
  if (await ctx.db.system.get('_storage', id)) await ctx.storage.delete(id)
}

export async function requireUser(ctx: QueryCtx): Promise<Id<'users'>> {
  const userId = await getAuthUserId(ctx)
  if (userId === null) throw new Error('Not signed in')
  return userId
}

export async function usernameOf(ctx: QueryCtx, userId: Id<'users'>): Promise<string> {
  const name = await ctx.runQuery(components.authUsername.public.getUsername, { userId })
  return name ?? 'Someone'
}

/** Whether this user has the admin role (reads and answers ideas). */
export async function isAdmin(ctx: QueryCtx, userId: Id<'users'>): Promise<boolean> {
  const user = await ctx.db.get('users', userId)
  return user?.role === 'admin'
}

/** Everyone with the admin role. */
export async function adminIds(ctx: QueryCtx): Promise<Id<'users'>[]> {
  const admins = await ctx.db
    .query('users')
    .withIndex('by_role', (q) => q.eq('role', 'admin'))
    .take(20)
  return admins.map((a) => a._id)
}

export async function requireAdmin(ctx: QueryCtx): Promise<Id<'users'>> {
  const me = await requireUser(ctx)
  if (!(await isAdmin(ctx, me))) throw new Error('Only the admin can do that')
  return me
}

/** Which character draws this person (1 when none was given). */
export async function characterOf(ctx: QueryCtx, userId: Id<'users'>): Promise<number> {
  const user = await ctx.db.get('users', userId)
  return user?.character ?? 1
}

/** What one person in a buddy link (the giver) lets the other one have. */
export type Sharing = { emergency: boolean; checkIns: boolean; lowAlerts: boolean }

/** What `giver` shares with the other person in this link. Nothing until the link is accepted. */
export function sharingOf(link: Doc<'buddyLinks'>, giver: Id<'users'>): Sharing {
  if (link.status !== 'accepted') return { emergency: false, checkIns: false, lowAlerts: false }
  const asOwner = link.ownerId === giver
  const emergency = asOwner ? link.ownerGrants !== false : link.buddyGrants === true
  const checkIns = (asOwner ? link.ownerShowsCheckIns : link.buddyShowsCheckIns) ?? true
  const lowAlerts = (asOwner ? link.ownerLowAlerts : link.buddyLowAlerts) ?? emergency
  return { emergency, checkIns: emergency && checkIns, lowAlerts }
}

function otherIn(link: Doc<'buddyLinks'>, userId: Id<'users'>): Id<'users'> {
  return link.ownerId === userId ? link.buddyId : link.ownerId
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

/** The buddies a user has given emergency rights to: they get the corn alert. */
export async function emergencyContacts(ctx: QueryCtx, userId: Id<'users'>): Promise<Id<'users'>[]> {
  const links = await linksOf(ctx, userId)
  return links.flatMap((l) => (sharingOf(l, userId).emergency ? [otherIn(l, userId)] : []))
}

/** The buddies a user lets know when they've had a few hard days in a row. */
export async function lowAlertContacts(ctx: QueryCtx, userId: Id<'users'>): Promise<Id<'users'>[]> {
  const links = await linksOf(ctx, userId)
  return links.flatMap((l) => (sharingOf(l, userId).lowAlerts ? [otherIn(l, userId)] : []))
}

/** What `person` shares with `holder`, or nothing when they aren't buddies. */
export async function sharingWith(ctx: QueryCtx, person: Id<'users'>, holder: Id<'users'>): Promise<Sharing> {
  for (const [ownerId, buddyId] of [
    [person, holder],
    [holder, person],
  ]) {
    const link = await ctx.db
      .query('buddyLinks')
      .withIndex('by_owner_and_buddy', (q) => q.eq('ownerId', ownerId).eq('buddyId', buddyId))
      .unique()
    if (link) return sharingOf(link, person)
  }
  return { emergency: false, checkIns: false, lowAlerts: false }
}

/** Has `person` given `holder` emergency rights? */
export async function hasEmergencyRights(ctx: QueryCtx, person: Id<'users'>, holder: Id<'users'>): Promise<boolean> {
  return (await sharingWith(ctx, person, holder)).emergency
}

/** The people whose emergency rights a user holds. */
export async function emergencyRightsHeld(ctx: QueryCtx, holder: Id<'users'>): Promise<Id<'users'>[]> {
  const links = await linksOf(ctx, holder)
  return links.flatMap((l) => {
    const other = otherIn(l, holder)
    return sharingOf(l, other).emergency ? [other] : []
  })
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
 * the latest check-in is recent and its score is at or below the threshold.
 */
export async function openState(ctx: QueryCtx, me: Id<'users'>, atOrBelow: number): Promise<OpenState> {
  const latest = await ctx.db
    .query('moodLogs')
    .withIndex('by_user', (q) => q.eq('userId', me))
    .order('desc')
    .first()
  if (!latest || latest._creationTime < Date.now() - RECENT_CHECKIN_MS) {
    return { canOpen: false, reason: 'NO_RECENT_CHECKIN' }
  }
  return latest.score <= atOrBelow ? { canOpen: true } : { canOpen: false, reason: 'FEELING_OKAY' }
}

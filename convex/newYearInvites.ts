import type { Doc, Id } from './_generated/dataModel'
import type { MutationCtx, QueryCtx } from './_generated/server'

/** Someone's row for the New Year event, if they have one. */
export async function inviteOf(ctx: QueryCtx, userId: Id<'users'>): Promise<Doc<'newYearInvites'> | null> {
  return await ctx.db
    .query('newYearInvites')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .first()
}

export async function patchInvite(
  ctx: MutationCtx,
  userId: Id<'users'>,
  fields: Partial<Pick<Doc<'newYearInvites'>, 'shownOn' | 'pushedAt' | 'sentAt' | 'declinedAt'>>,
) {
  const row = await inviteOf(ctx, userId)
  if (row) await ctx.db.patch('newYearInvites', row._id, fields)
  else await ctx.db.insert('newYearInvites', { userId, ...fields })
}

/** They sent a New Year postcard or gift: no more invitations. */
export async function markNewYearSent(ctx: MutationCtx, userId: Id<'users'>) {
  await patchInvite(ctx, userId, { sentAt: Date.now() })
}

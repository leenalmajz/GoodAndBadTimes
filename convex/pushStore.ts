import { v } from 'convex/values'
import { env, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { emergencyContacts, requireUser, usernameOf } from './lib'

/** The public VAPID key the browser needs to subscribe, or null if push isn't set up. */
export const publicKey = query({
  args: {},
  returns: v.union(v.string(), v.null()),
  handler: async () => env.VAPID_PUBLIC_KEY ?? null,
})

/** Save this device's push subscription for the signed-in user. */
export const subscribe = mutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    if (!args.endpoint.startsWith('https://') || args.endpoint.length > 2000) throw new Error('Bad endpoint')
    const existing = await ctx.db
      .query('pushSubscriptions')
      .withIndex('by_endpoint', (q) => q.eq('endpoint', args.endpoint))
      .first()
    if (existing) {
      await ctx.db.patch('pushSubscriptions', existing._id, { userId: me, p256dh: args.p256dh, auth: args.auth })
    } else {
      await ctx.db.insert('pushSubscriptions', { userId: me, ...args })
    }
    return null
  },
})

/** Stop alerts on this device. */
export const unsubscribe = mutation({
  args: { endpoint: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const existing = await ctx.db
      .query('pushSubscriptions')
      .withIndex('by_endpoint', (q) => q.eq('endpoint', args.endpoint))
      .first()
    if (existing && existing.userId === me) await ctx.db.delete('pushSubscriptions', existing._id)
    return null
  },
})

/** Whether this device's subscription is registered for the signed-in user. */
export const isSubscribed = query({
  args: { endpoint: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return false
    const existing = await ctx.db
      .query('pushSubscriptions')
      .withIndex('by_endpoint', (q) => q.eq('endpoint', args.endpoint))
      .first()
    return existing?.userId === me
  },
})

export const sosTargets = internalQuery({
  args: { alertId: v.id('sosAlerts') },
  returns: v.union(
    v.null(),
    v.object({
      ownerName: v.string(),
      buddies: v.array(
        v.object({
          username: v.string(),
          subscriptions: v.array(v.object({ endpoint: v.string(), p256dh: v.string(), auth: v.string() })),
        }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const alert = await ctx.db.get('sosAlerts', args.alertId)
    if (!alert || alert.status !== 'active') return null
    const buddyIds = await emergencyContacts(ctx, alert.userId)
    const buddies = await Promise.all(
      buddyIds.map(async (id) => {
        const subs = await ctx.db
          .query('pushSubscriptions')
          .withIndex('by_user', (q) => q.eq('userId', id))
          .take(10)
        return {
          username: await usernameOf(ctx, id),
          subscriptions: subs.map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })),
        }
      }),
    )
    return { ownerName: await usernameOf(ctx, alert.userId), buddies }
  },
})

/** One user's devices, for a gentle personal notification. */
export const userSubscriptions = internalQuery({
  args: { userId: v.id('users') },
  returns: v.array(v.object({ endpoint: v.string(), p256dh: v.string(), auth: v.string() })),
  handler: async (ctx, args) => {
    const subs = await ctx.db
      .query('pushSubscriptions')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))
      .take(10)
    return subs.map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth }))
  },
})

/** Everyone with check-in reminders on: their time zone and when they last checked in. */
export const reminderTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({ userId: v.id('users'), timeZone: v.union(v.string(), v.null()), lastCheckIn: v.union(v.number(), v.null()) }),
  ),
  handler: async (ctx) => {
    const users = await ctx.db
      .query('users')
      .withIndex('by_check_in_reminders', (q) => q.eq('checkInReminders', true))
      .take(1000)
    return await Promise.all(
      users.map(async (u) => {
        const last = await ctx.db
          .query('moodLogs')
          .withIndex('by_user', (q) => q.eq('userId', u._id))
          .order('desc')
          .first()
        return { userId: u._id, timeZone: u.timeZone ?? null, lastCheckIn: last?._creationTime ?? null }
      }),
    )
  },
})

/** Everyone with the journal reminder on, their time zone, and the weekdays with an evening routine (Sunday first). */
export const journalReminderTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({ userId: v.id('users'), timeZone: v.union(v.string(), v.null()), eveningDays: v.array(v.boolean()) }),
  ),
  handler: async (ctx) => {
    const users = await ctx.db
      .query('users')
      .withIndex('by_journal_reminder', (q) => q.eq('journalReminder', true))
      .take(1000)
    return await Promise.all(
      users.map(async (u) => {
        const evening = await ctx.db
          .query('routines')
          .withIndex('by_user_and_kind', (q) => q.eq('userId', u._id).eq('kind', 'evening'))
          .first()
        return { userId: u._id, timeZone: u.timeZone ?? null, eveningDays: evening?.on ? evening.days : [] }
      }),
    )
  },
})

export const forgetEndpoints = internalMutation({
  args: { endpoints: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const endpoint of args.endpoints) {
      const sub = await ctx.db
        .query('pushSubscriptions')
        .withIndex('by_endpoint', (q) => q.eq('endpoint', endpoint))
        .first()
      if (sub) await ctx.db.delete('pushSubscriptions', sub._id)
    }
    return null
  },
})

export const recordDelivery = internalMutation({
  args: {
    alertId: v.id('sosAlerts'),
    devicesNotified: v.number(),
    failures: v.number(),
    buddiesWithoutDevices: v.array(v.string()),
    error: v.optional(v.string()),
    goneEndpoints: v.array(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { alertId, goneEndpoints, ...delivery }) => {
    for (const endpoint of goneEndpoints) {
      const sub = await ctx.db
        .query('pushSubscriptions')
        .withIndex('by_endpoint', (q) => q.eq('endpoint', endpoint))
        .first()
      if (sub) await ctx.db.delete('pushSubscriptions', sub._id)
    }
    const alert = await ctx.db.get('sosAlerts', alertId)
    if (alert) await ctx.db.patch('sosAlerts', alertId, { delivery: { at: Date.now(), ...delivery } })
    return null
  },
})

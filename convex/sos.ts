import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalMutation, mutation, query } from './_generated/server'
import {
  characterOf,
  SOS_WINDOW_MS,
  emergencyContacts,
  emergencyRightsHeld,
  hasEmergencyRights,
  requireUser,
  sharingWith,
  usernameOf,
} from './lib'

const RESEND_COOLDOWN_MS = 60 * 1000
const LOG_LOOKBACK_MS = 48 * 60 * 60 * 1000

const deliveryView = v.optional(
  v.object({
    at: v.number(),
    devicesNotified: v.number(),
    failures: v.number(),
    buddiesWithoutDevices: v.array(v.string()),
    error: v.optional(v.string()),
  }),
)

/** Held the corn: alert accepted buddies and open the 4-hour window. */
export const trigger = mutation({
  args: {},
  returns: v.union(
    v.object({ status: v.literal('NO_BUDDY') }),
    v.object({ status: v.union(v.literal('SENT'), v.literal('RECENTLY_SENT')), alertId: v.id('sosAlerts') }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx)
    const buddies = await emergencyContacts(ctx, me)
    if (buddies.length === 0) return { status: 'NO_BUDDY' as const }

    const now = Date.now()
    const expiresAt = now + SOS_WINDOW_MS
    const active = await ctx.db
      .query('sosAlerts')
      .withIndex('by_user_and_status', (q) => q.eq('userId', me).eq('status', 'active'))
      .first()

    let alertId
    if (active) {
      if (now - active.lastSentAt < RESEND_COOLDOWN_MS) {
        return { status: 'RECENTLY_SENT' as const, alertId: active._id }
      }
      // Pressed again: a fresh alert. Reset the acknowledgement and extend the window.
      await ctx.db.patch('sosAlerts', active._id, {
        expiresAt,
        lastSentAt: now,
        acknowledgedBy: undefined,
        acknowledgedAt: undefined,
      })
      alertId = active._id
    } else {
      alertId = await ctx.db.insert('sosAlerts', { userId: me, status: 'active', expiresAt, lastSentAt: now })
    }

    await ctx.scheduler.runAt(expiresAt, internal.sos.expire, { alertId })
    await ctx.scheduler.runAfter(0, internal.push.sendSosPush, { alertId })
    return { status: 'SENT' as const, alertId }
  },
})

/** Scheduled at expiresAt. Ignores runs made stale by a later re-press. */
export const expire = internalMutation({
  args: { alertId: v.id('sosAlerts') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const alert = await ctx.db.get('sosAlerts', args.alertId)
    if (alert && alert.status === 'active' && alert.expiresAt <= Date.now()) {
      await ctx.db.patch('sosAlerts', alert._id, { status: 'ended' })
    }
    return null
  },
})

/** "I'm okay now": the owner ends their alert and closes the window early. */
export const end = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const me = await requireUser(ctx)
    const active = await ctx.db
      .query('sosAlerts')
      .withIndex('by_user_and_status', (q) => q.eq('userId', me).eq('status', 'active'))
      .first()
    if (active) await ctx.db.patch('sosAlerts', active._id, { status: 'ended' })
    return null
  },
})

/** A buddy saying "I'm on it". */
export const acknowledge = mutation({
  args: { alertId: v.id('sosAlerts') },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const alert = await ctx.db.get('sosAlerts', args.alertId)
    if (!alert || alert.status !== 'active' || !(await hasEmergencyRights(ctx, alert.userId, me))) {
      throw new Error('Alert not found')
    }
    await ctx.db.patch('sosAlerts', alert._id, { acknowledgedBy: me, acknowledgedAt: Date.now() })
    return null
  },
})

/** The signed-in user's own active alert, for the status sheet. */
export const mine = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      alertId: v.id('sosAlerts'),
      lastSentAt: v.number(),
      expiresAt: v.number(),
      acknowledgedByName: v.optional(v.string()),
      acknowledgedAt: v.optional(v.number()),
      delivery: deliveryView,
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return null
    const alert = await ctx.db
      .query('sosAlerts')
      .withIndex('by_user_and_status', (q) => q.eq('userId', me).eq('status', 'active'))
      .first()
    if (!alert) return null
    return {
      alertId: alert._id,
      lastSentAt: alert.lastSentAt,
      expiresAt: alert.expiresAt,
      acknowledgedByName: alert.acknowledgedBy ? await usernameOf(ctx, alert.acknowledgedBy) : undefined,
      acknowledgedAt: alert.acknowledgedAt,
      delivery: alert.delivery,
    }
  },
})

/**
 * Active alerts from the people I support, with their recent logs.
 * Logs are only returned while the alert is active and they've given me emergency rights.
 */
export const forMe = query({
  args: {},
  returns: v.array(
    v.object({
      alertId: v.id('sosAlerts'),
      username: v.string(),
      character: v.number(),
      lastSentAt: v.number(),
      expiresAt: v.number(),
      acknowledgedByMe: v.boolean(),
      acknowledgedByName: v.optional(v.string()),
      showsCheckIns: v.boolean(),
      logs: v.array(
        v.object({
          _id: v.id('moodLogs'),
          _creationTime: v.number(),
          score: v.number(),
          emotions: v.array(v.string()),
          // Notes are private to the owner and never shared with buddies.
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const now = Date.now()
    const people = await emergencyRightsHeld(ctx, me)

    const results = []
    for (const personId of people) {
      const alert = await ctx.db
        .query('sosAlerts')
        .withIndex('by_user_and_status', (q) => q.eq('userId', personId).eq('status', 'active'))
        .first()
      if (!alert || alert.expiresAt <= now) continue
      // Their check-ins only if they chose to show them to me.
      const showsCheckIns = (await sharingWith(ctx, personId, me)).checkIns
      const logs = showsCheckIns
        ? await ctx.db
            .query('moodLogs')
            .withIndex('by_user', (q) => q.eq('userId', personId).gte('_creationTime', now - LOG_LOOKBACK_MS))
            .order('desc')
            .take(30)
        : []
      results.push({
        alertId: alert._id,
        username: await usernameOf(ctx, personId),
        character: await characterOf(ctx, personId),
        lastSentAt: alert.lastSentAt,
        expiresAt: alert.expiresAt,
        acknowledgedByMe: alert.acknowledgedBy === me,
        acknowledgedByName: alert.acknowledgedBy ? await usernameOf(ctx, alert.acknowledgedBy) : undefined,
        showsCheckIns,
        logs: logs.map(({ _id, _creationTime, score, emotions }) => ({ _id, _creationTime, score, emotions })),
      })
    }
    return results
  },
})

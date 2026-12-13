'use node'

import { v } from 'convex/values'
import { WebPushError, sendNotification } from 'web-push'
import { internal } from './_generated/api'
import { env, internalAction } from './_generated/server'

/** Send the SOS notification to every device of every accepted buddy. */
export const sendSosPush = internalAction({
  args: { alertId: v.id('sosAlerts') },
  returns: v.null(),
  handler: async (ctx, { alertId }) => {
    const targets = await ctx.runQuery(internal.pushStore.sosTargets, { alertId })
    if (!targets) return null

    const buddiesWithoutDevices = targets.buddies.filter((b) => b.subscriptions.length === 0).map((b) => b.username)
    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
      await ctx.runMutation(internal.pushStore.recordDelivery, {
        alertId,
        devicesNotified: 0,
        failures: 0,
        buddiesWithoutDevices,
        error: 'Push notifications are not set up on the server.',
        goneEndpoints: [],
      })
      return null
    }

    const payload = JSON.stringify({
      title: `💜 ${targets.ownerName} needs you now`,
      body: `${targets.ownerName} held their corn. Please reach out to them right away.`,
      tag: `sos-${alertId}`,
      url: '/',
    })

    let devicesNotified = 0
    let failures = 0
    const goneEndpoints: string[] = []
    const subs = targets.buddies.flatMap((b) => b.subscriptions)
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            {
              TTL: 4 * 60 * 60,
              urgency: 'high',
              vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY },
            },
          )
          devicesNotified++
        } catch (err) {
          failures++
          // 404/410: the browser dropped this subscription; forget it.
          if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
            goneEndpoints.push(sub.endpoint)
          } else {
            console.error('Push failed', err)
          }
        }
      }),
    )

    await ctx.runMutation(internal.pushStore.recordDelivery, {
      alertId,
      devicesNotified,
      failures,
      buddiesWithoutDevices,
      goneEndpoints,
    })
    return null
  },
})

/** A gentle, non-urgent notification to one user (gifts and similar). Best effort. */
export const sendUserPush = internalAction({
  args: { userId: v.id('users'), title: v.string(), body: v.string(), tag: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return null
    const subs = await ctx.runQuery(internal.pushStore.userSubscriptions, { userId: args.userId })
    const payload = JSON.stringify({ title: args.title, body: args.body, tag: args.tag, url: '/', gentle: true })
    const gone: string[] = []
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
            TTL: 24 * 60 * 60,
            urgency: 'normal',
            vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY },
          })
        } catch (err) {
          if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) gone.push(sub.endpoint)
          else console.error('Push failed', err)
        }
      }),
    )
    if (gone.length > 0) await ctx.runMutation(internal.pushStore.forgetEndpoints, { endpoints: gone })
    return null
  },
})

'use node'

import { v } from 'convex/values'
import { WebPushError, sendNotification } from 'web-push'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { type ActionCtx, env, internalAction } from './_generated/server'
import { offsetMsOf } from './days'
import { NEW_YEAR, newYearSendable } from './newYearEvent'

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

/** Send one gentle notification to all of a user's devices. Best effort. */
async function pushToUser(
  ctx: ActionCtx,
  userId: Id<'users'>,
  {
    url = '/',
    ttl = 24 * 60 * 60,
    ...notification
  }: { title: string; body: string; tag: string; url?: string; /** Seconds it's still worth delivering. */ ttl?: number },
) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return
  const subs = await ctx.runQuery(internal.pushStore.userSubscriptions, { userId })
  const payload = JSON.stringify({ ...notification, url, gentle: true })
  const gone: string[] = []
  await Promise.all(
    subs.map(async (sub) => {
      try {
        await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, {
          TTL: ttl,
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
}

/** A gentle, non-urgent notification to one user (gifts and similar). Best effort. */
export const sendUserPush = internalAction({
  args: { userId: v.id('users'), title: v.string(), body: v.string(), tag: v.string(), url: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { userId, ...notification }) => {
    await pushToUser(ctx, userId, notification)
    return null
  },
})

/** Local hours for the check-in reminders. */
const REMINDER_HOURS = new Map([
  [9, '☀️ Good morning. How are you feeling?'],
  [14, '🌤️ Afternoon check-in: how is your day going?'],
  [20, '🌙 Evening check-in: how was today?'],
])
/** No reminder if they checked in this recently. */
const RECENT_CHECK_IN_MS = 3 * 60 * 60 * 1000

function localHour(timeZone: string | null, now: Date) {
  try {
    const hour = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: timeZone ?? 'UTC' }).format(now)
    return Number(hour)
  } catch {
    return now.getUTCHours()
  }
}

/** Every hour: remind people whose local time is 9:00, 14:00 or 20:00, unless they checked in recently. */
export const sendCheckInReminders = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = new Date()
    const targets = await ctx.runQuery(internal.pushStore.reminderTargets, {})
    await Promise.all(
      targets.map(async (t) => {
        const title = REMINDER_HOURS.get(localHour(t.timeZone, now))
        if (!title) return
        if (t.lastCheckIn !== null && now.getTime() - t.lastCheckIn < RECENT_CHECK_IN_MS) return
        await pushToUser(ctx, t.userId, { title, body: 'Tap to check in. It only takes a moment 💜', tag: 'check-in-reminder' })
      }),
    )
    return null
  },
})

/** Local hour for the journal reminder. */
const JOURNAL_HOUR = 21

/** Every hour: remind people whose local time is 21:00 to journal. Opens the journal. */
export const sendJournalReminders = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = new Date()
    const targets = await ctx.runQuery(internal.pushStore.journalReminderTargets, {})
    await Promise.all(
      targets
        .filter((t) => localHour(t.timeZone, now) === JOURNAL_HOUR)
        // The evening routine has its own notification: not two on one evening.
        .filter((t) => !t.eveningDays[localDateAndMinute(t.timeZone, now).weekday])
        .map((t) =>
          pushToUser(ctx, t.userId, {
            title: '📓 Time to journal',
            body: 'A few words or a sketch about today. Only you can read it.',
            tag: 'journal-reminder',
            url: '/open-journal',
          }),
        ),
    )
    return null
  },
})

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Today's date (YYYY-MM-DD), weekday (0 = Sunday) and minutes after midnight in a time zone. */
function localDateAndMinute(timeZone: string | null, now: Date): { date: string; weekday: number; minute: number } {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone ?? 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    }).formatToParts(now)
  } catch {
    return localDateAndMinute('UTC', now)
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    weekday: Math.max(0, WEEKDAYS.indexOf(get('weekday'))),
    minute: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

/** Send a timed notification within this long after its time, so a late or skipped run still sends it. */
const WINDOW_MINUTES = 30

/** Every 5 minutes: "some goals are still open", at each person's own time, on days that have any. */
export const sendGoalReminders = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = new Date()
    const targets = await ctx.runQuery(internal.goals.reminderTargets, {})
    await Promise.all(
      targets.map(async (t) => {
        const { date, minute } = localDateAndMinute(t.timeZone, now)
        const since = minute - t.minute
        if (t.remindedOn === date || since < 0 || since >= WINDOW_MINUTES) return
        if (!(await ctx.runMutation(internal.goals.claimReminder, { userId: t.userId, date }))) return
        await pushToUser(ctx, t.userId, {
          title: '🌽 Your goals for today',
          body: 'There is still time for one, if you feel like it 💜',
          tag: 'goal-reminder',
          url: '/goals',
          ttl: 3 * 60 * 60,
        })
      }),
    )
    return null
  },
})

/** Every 5 minutes: "time for your evening routine", at each person's own time. */
export const sendEveningRoutines = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = new Date()
    const targets = await ctx.runQuery(internal.routines.eveningTargets, {})
    await Promise.all(
      targets.map(async (t) => {
        const { date, weekday, minute } = localDateAndMinute(t.timeZone, now)
        const since = minute - t.minute
        if (!t.days[weekday] || t.remindedOn === date || since < 0 || since >= WINDOW_MINUTES) return
        if (!(await ctx.runMutation(internal.routines.claimEvening, { userId: t.userId, date }))) return
        await pushToUser(ctx, t.userId, {
          title: '🌙 Time to wind down',
          body: 'Your evening routine is ready. One small step at a time 💜',
          tag: 'evening-routine',
          url: '/evening-routine',
          ttl: 3 * 60 * 60,
        })
      }),
    )
    return null
  },
})

/** Not later than this local hour: a missed run still sends that day, but not in the night. */
const NEW_YEAR_LAST_HOUR = 21

/**
 * Until the New Year event ends: invite people to send a postcard, from 10:00 local time, and again every 3 days
 * until they've sent one or said they don't want to.
 */
export const sendNewYearInvites = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = new Date()
    if (!newYearSendable(now.getTime())) return null
    const targets = await ctx.runQuery(internal.newYear.pushTargets, {})
    await Promise.all(
      targets.map(async (t) => {
        // No saved time zone: use the offset the app last sent.
        const localAt = (at: number) =>
          t.timeZone === null && t.tzOffset !== null
            ? localDateAndMinute('UTC', new Date(at - offsetMsOf(t.tzOffset)))
            : localDateAndMinute(t.timeZone, new Date(at))
        const local = localAt(now.getTime())
        const hour = Math.floor(local.minute / 60)
        if (local.date > NEW_YEAR.lastDay || hour < NEW_YEAR.pushHour || hour > NEW_YEAR_LAST_HOUR) return
        // Whole local days, so each one can come at 10:00 again.
        const daysSince =
          t.lastPush === null ? Infinity : (Date.parse(local.date) - Date.parse(localAt(t.lastPush).date)) / 86_400_000
        if (daysSince < NEW_YEAR.pushEveryDays) return
        // Claimed first, so nobody is ever asked twice.
        if (!(await ctx.runMutation(internal.newYear.claimPush, { userId: t.userId, lastPush: t.lastPush }))) return
        await pushToUser(ctx, t.userId, {
          title: `🎆 Send your buddy a postcard for ${NEW_YEAR.year}`,
          body: 'A few kind words for the new year. Tap to make one 💜',
          tag: 'new-year-invite',
          url: '/new-year',
          ttl: 12 * 60 * 60,
        })
      }),
    )
    return null
  },
})

/** Ask within this long after the wake time, so a late or skipped run still asks (once). */
const WAKE_WINDOW_MINUTES = 30

/** Reminders while there's no answer, in turn. */
const WAKE_REMINDERS = [
  { title: '🌤️ Still in bed?', body: 'One foot out is a good start. Tap when you’re up 💜' },
  { title: '⏰ Time to get up', body: 'Sit up, take a sip of water, then tap to say you’re up.' },
  { title: '🌽 Your corn is waiting for you', body: 'No rush to be cheerful. Just let us know when you’re up.' },
  { title: '☀️ Did you wake up?', body: 'Open the curtains a little and tap to tell us 💜' },
]

/**
 * Every 5 minutes: ask "Did you wake up?" at each person's wake time for today's weekday, again after "Not yet",
 * and every 5 minutes for an hour while there's no answer.
 */
export const sendWakeUps = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = new Date()
    const targets = await ctx.runQuery(internal.wakeUp.wakeTargets, {})
    const ask = async (userId: Id<'users'>) =>
      pushToUser(ctx, userId, {
        title: '☀️ Good morning! Did you wake up?',
        body: 'Tap to tell us. Your buddies will be glad to know 💜',
        tag: 'wake-up',
        url: '/wake-up',
      })
    await Promise.all(
      targets.map(async (t) => {
        const { date, weekday, minute } = localDateAndMinute(t.timeZone, now)
        const wakeMinute = t.times[weekday]
        if (wakeMinute === null || wakeMinute === undefined || t.lastDate === date) return
        const since = minute - wakeMinute
        if (since < 0 || since >= WAKE_WINDOW_MINUTES) return
        if (await ctx.runMutation(internal.wakeUp.startMorning, { userId: t.userId, date })) await ask(t.userId)
      }),
    )
    const again = await ctx.runMutation(internal.wakeUp.takeDueReminders, {})
    await Promise.all(
      again.map((r) =>
        pushToUser(ctx, r.userId, {
          ...WAKE_REMINDERS[Math.floor(r.minutes / 5) % WAKE_REMINDERS.length],
          tag: 'wake-up',
          url: '/wake-up',
          // A phone that was off shouldn't get them all at once later.
          ttl: 5 * 60,
        }),
      ),
    )
    return null
  },
})

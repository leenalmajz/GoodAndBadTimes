import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

// Check-in reminders go out at 9:00, 14:00 and 20:00 local time, so look every hour.
// No minute given: Convex spreads it away from the top of the hour.
crons.hourly('check-in reminders', {}, internal.push.sendCheckInReminders)
// The journal reminder at 21:00 local time.
crons.hourly('journal reminders', {}, internal.push.sendJournalReminders)

// "Did you wake up?" at each person's own wake time (kept to 5-minute steps).
crons.interval('wake-ups', { minutes: 5 }, internal.push.sendWakeUps)

export default crons

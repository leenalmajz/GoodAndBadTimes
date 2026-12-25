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

// The evening routine, at each person's own time (also kept to 5-minute steps).
crons.interval('evening routines', { minutes: 5 }, internal.push.sendEveningRoutines)

// Goals still open today, at each person's own time (also kept to 5-minute steps).
crons.interval('goal reminders', { minutes: 5 }, internal.push.sendGoalReminders)

// The New Year invitation, every 3 days from 10:00 local time until January 5. (Its end date is checked too, so
// later years send nothing.)
crons.cron('new year invitations', '3,33 * * 1,12 *', internal.push.sendNewYearInvites)

export default crons

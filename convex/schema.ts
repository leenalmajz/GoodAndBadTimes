import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'
import { routineKind, routineStep } from './routineValidators'
import { studyMode, studyPlan, studyRoom } from './studyValidators'

export default defineSchema({
  // Usernames and passkeys live in the Convex Auth components, not here.
  // character: which Purple Corn character draws this person in hugs and songs (src/lib/characters.ts).
  // role: 'admin' reads and answers ideas (set with `npx convex run users:setRole`). Missing = regular user.
  users: defineTable({
    character: v.optional(v.number()),
    role: v.optional(v.literal('admin')),
    // Check-in reminders 3 times a day, in the user's own time zone (IANA name, e.g. "Europe/Vienna").
    checkInReminders: v.optional(v.boolean()),
    // A reminder to journal at 21:00 local time.
    journalReminder: v.optional(v.boolean()),
    timeZone: v.optional(v.string()),
    // Admin: the newest idea or reply there when the ideas inbox was last open (its _creationTime).
    ideasSeenAt: v.optional(v.number()),
    // The goals map: the square this person's character stands on (missing = 0, the start)
    // and the outfit it wears (an id from the shop in convex/boardSquares.ts; missing = none).
    boardSquare: v.optional(v.number()),
    accessory: v.optional(v.string()),
    // Purple corn kernels: the game's currency (missing = 0), and the outfits bought with them.
    kernels: v.optional(v.number()),
    ownedAccessories: v.optional(v.array(v.string())),
    // Goals this person has written, most recent first: offered as one-tap goals on later days.
    savedGoals: v.optional(v.array(v.string())),
    // The same for weekly goals, with how many times a week.
    savedWeeklyGoals: v.optional(v.array(v.object({ text: v.string(), target: v.number() }))),
    // A reminder on days with goals still open: its time (minutes after local midnight, kept while off) and the
    // local date (YYYY-MM-DD) of the last one.
    goalReminderOn: v.optional(v.literal(true)),
    goalReminderMinute: v.optional(v.number()),
    goalRemindedOn: v.optional(v.string()),
    // The app's last Date.getTimezoneOffset() (minutes), for server-side "this week" (e.g. supporting a buddy).
    tzOffset: v.optional(v.number()),
    // Set once they've written their first weekly and daily goals on the Goals page.
    cornPathStarted: v.optional(v.literal(true)),
    // Wake-up times: one per weekday, Sunday first (JS getDay order), in minutes after local midnight
    // (450 = 7:30); null = no wake-up that day. Kept when switched off, so they come back.
    wakeTimes: v.optional(v.array(v.union(v.number(), v.null()))),
    wakeUpOn: v.optional(v.literal(true)),
    // Older: one wake-up time for every day. Replaced by wakeTimes the next time they save.
    wakeMinute: v.optional(v.number()),
  })
    .index('by_role', ['role'])
    .index('by_wake_minute', ['wakeMinute'])
    .index('by_wake_up_on', ['wakeUpOn'])
    .index('by_check_in_reminders', ['checkInReminders'])
    .index('by_journal_reminder', ['journalReminder'])
    .index('by_goal_reminder_on', ['goalReminderOn']),

  moodLogs: defineTable({
    userId: v.id('users'),
    score: v.number(), // 0 (worst) – 100 (best)
    emotions: v.array(v.string()),
    note: v.optional(v.string()),
    // The note, locked on their phone instead (convex/locks.ts).
    sealedNote: v.optional(v.string()),
  }).index('by_user', ['userId']),

  // One buddy connection per pair: ownerId sent the request, buddyId accepted it.
  // Each side separately decides whether the other has emergency rights (gets their SOS and
  // hard-days alerts). ownerGrants missing = true: older links were "alerts from owner go to buddy".
  buddyLinks: defineTable({
    ownerId: v.id('users'),
    buddyId: v.id('users'),
    status: v.union(v.literal('pending'), v.literal('accepted')),
    ownerGrants: v.optional(v.boolean()), // buddyId has ownerId's emergency rights
    buddyGrants: v.optional(v.boolean()), // ownerId has buddyId's emergency rights
    // With emergency rights: whether they also see the other's recent check-ins while the corn is held.
    // Missing = yes, as before.
    ownerShowsCheckIns: v.optional(v.boolean()),
    buddyShowsCheckIns: v.optional(v.boolean()),
    // Whether they get the heads-up after the other has had a few hard days in a row.
    // Missing = the same as the emergency rights, as before.
    ownerLowAlerts: v.optional(v.boolean()),
    buddyLowAlerts: v.optional(v.boolean()),
  })
    .index('by_owner', ['ownerId'])
    .index('by_buddy', ['buddyId'])
    .index('by_owner_and_buddy', ['ownerId', 'buddyId']),

  // When a hard-days alert last went to someone's emergency buddies, so it isn't repeated daily.
  badDayAlerts: defineTable({
    userId: v.id('users'),
    sentAt: v.number(),
  }).index('by_user', ['userId']),

  // A held-down corn. While active, accepted buddies can see the owner's recent logs.
  sosAlerts: defineTable({
    userId: v.id('users'),
    status: v.union(v.literal('active'), v.literal('ended')),
    expiresAt: v.number(),
    lastSentAt: v.number(),
    acknowledgedBy: v.optional(v.id('users')),
    acknowledgedAt: v.optional(v.number()),
    delivery: v.optional(
      v.object({
        at: v.number(),
        devicesNotified: v.number(),
        failures: v.number(),
        buddiesWithoutDevices: v.array(v.string()),
        error: v.optional(v.string()),
      }),
    ),
  }).index('by_user_and_status', ['userId', 'status']),

  // Funny videos anyone can share; everyone sees them in the feed.
  funnyVideos: defineTable({
    youtubeId: v.string(),
    title: v.string(),
    addedBy: v.id('users'),
    // A YouTube Short (vertical, no seek bar or rotate button). Missing = not checked yet.
    isShort: v.optional(v.boolean()),
  })
    .index('by_youtube_id', ['youtubeId'])
    .index('by_added_by', ['addedBy']),

  // Watched for 20 seconds (or nearly to the end): shown after the unwatched ones.
  watchedVideos: defineTable({
    userId: v.id('users'),
    videoId: v.id('funnyVideos'),
  }).index('by_user_and_video', ['userId', 'videoId']),

  // Ideas to make the app better. Anonymous to the admin: authorId is never sent to her.
  ideas: defineTable({
    authorId: v.id('users'),
    text: v.string(),
    status: v.union(
      v.literal('sent'),
      v.literal('read'),
      v.literal('in_progress'),
      v.literal('declined'),
      v.literal('not_clear'),
    ),
  }).index('by_author', ['authorId']),

  // The back-and-forth when the admin marks an idea "not clear".
  ideaMessages: defineTable({
    ideaId: v.id('ideas'),
    fromAdmin: v.boolean(),
    text: v.string(),
  }).index('by_idea', ['ideaId']),

  // "Not funny anymore": hidden for this user only.
  hiddenVideos: defineTable({
    userId: v.id('users'),
    videoId: v.id('funnyVideos'),
  }).index('by_user_and_video', ['userId', 'videoId']),

  // Virtual postcards between linked buddies. Content is revealed when opened.
  postcards: defineTable({
    fromId: v.id('users'),
    toId: v.id('users'),
    message: v.optional(v.string()),
    // Locked for the receiver on the sender's phone: the message is in here, and the drawing is locked too.
    sealed: v.optional(v.string()),
    drawingId: v.optional(v.id('_storage')),
    // Stickers placed on either side: x/y in % of the card, r = tilt in degrees.
    stickers: v.optional(
      v.array(
        v.object({
          id: v.string(),
          x: v.number(),
          y: v.number(),
          r: v.number(),
          side: v.union(v.literal('front'), v.literal('back')),
        }),
      ),
    ),
    openedAt: v.optional(v.number()),
    // A ready-made front instead of a drawing (convex/newYearEvent.ts). These open any time, not only on hard days.
    design: v.optional(v.literal('new-year-2027')),
    // Sent together with this gift, in one go.
    giftId: v.optional(v.id('gifts')),
    // The receiver deleted it: its content is gone, and only this row stays (for the sender's list and limits).
    deletedAt: v.optional(v.number()),
  })
    .index('by_to', ['toId'])
    .index('by_from', ['fromId']),

  // The New Year event, one row per person: when they were last invited (their local date), when the last
  // notification went out, when they first sent something from it (which ends the invitations in the app),
  // and when they said they don't want to (which ends the notifications too).
  newYearInvites: defineTable({
    userId: v.id('users'),
    shownOn: v.optional(v.string()),
    pushedAt: v.optional(v.number()),
    sentAt: v.optional(v.number()),
    declinedAt: v.optional(v.number()),
  }).index('by_user', ['userId']),

  // Recorded or uploaded video messages for one buddy. Revealed when opened.
  // Voice messages (older ones are video): saved for the receiver's hardest moments.
  videoMessages: defineTable({
    fromId: v.id('users'),
    toId: v.id('users'),
    videoId: v.id('_storage'), // the recording (voice now; older messages are videos)
    kind: v.optional(v.union(v.literal('video'), v.literal('audio'))),
    prompt: v.optional(v.string()),
    // Locked for the receiver on the sender's phone: the prompt is in here, and the recording is locked too.
    sealed: v.optional(v.string()),
    openedAt: v.optional(v.number()),
    // The receiver deleted it: its content is gone, and only this row stays (for the sender's list and limits).
    deletedAt: v.optional(v.number()),
  })
    .index('by_to', ['toId'])
    .index('by_from', ['fromId']),

  // Public keys, and private keys wrapped with a code only their owner has (convex/locks.ts).
  locks: defineTable({
    userId: v.id('users'),
    publicKey: v.string(),
    wrapped: v.string(),
  }).index('by_user', ['userId']),

  // Private journal. Only the owner can ever read it.
  // sealed: the title and text, locked on their phone; then body is empty, and the sketch or photo is locked too.
  journalEntries: defineTable({
    userId: v.id('users'),
    title: v.optional(v.string()),
    body: v.string(),
    sealed: v.optional(v.string()),
    drawingId: v.optional(v.id('_storage')),
    photoId: v.optional(v.id('_storage')),
    // Older pages store bare sticker ids (shown in a row); newer ones store where each sticker was placed.
    stickers: v.optional(v.array(v.union(v.string(), v.object({ id: v.string(), x: v.number(), y: v.number(), r: v.number() })))),
  }).index('by_user', ['userId']),

  // A voucher (PDF or picture) a buddy bought and wrapped. Shown as a gift box until opened.
  gifts: defineTable({
    fromId: v.id('users'),
    toId: v.id('users'),
    shopId: v.string(),
    amount: v.number(),
    note: v.optional(v.string()),
    fileId: v.id('_storage'),
    fileKind: v.union(v.literal('pdf'), v.literal('image')),
    openedAt: v.optional(v.number()),
    usedAt: v.optional(v.number()),
    // Sent together with this postcard, in one go.
    postcardId: v.optional(v.id('postcards')),
    // The receiver deleted it: its content is gone, and only this row stays (for the sender's list and limits).
    deletedAt: v.optional(v.number()),
  })
    .index('by_to', ['toId'])
    .index('by_from', ['fromId']),

  // Virtual hugs. Shown full screen to the receiver the next time they open the app, then marked seen.
  hugs: defineTable({
    fromId: v.id('users'),
    toId: v.id('users'),
    note: v.optional(v.string()),
    seenAt: v.optional(v.number()),
  })
    .index('by_to_and_seen', ['toId', 'seenAt'])
    .index('by_from', ['fromId']),

  // Songs shared from Spotify. Shown full screen to the receiver the next time they open the app, then kept to replay.
  songs: defineTable({
    fromId: v.id('users'),
    toId: v.id('users'),
    spotifyType: v.union(v.literal('track'), v.literal('album'), v.literal('playlist'), v.literal('episode')),
    spotifyId: v.string(),
    title: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    note: v.optional(v.string()),
    seenAt: v.optional(v.number()),
    // The receiver deleted it: its content is gone, and only this row stays (for the sender's list and limits).
    deletedAt: v.optional(v.number()),
  })
    .index('by_to_and_seen', ['toId', 'seenAt'])
    .index('by_to', ['toId'])
    .index('by_from', ['fromId']),

  // "Did that help?" answers after a grounding task; used to suggest what helps first.
  groundingRatings: defineTable({
    userId: v.id('users'),
    situation: v.union(v.literal('split'), v.literal('numb'), v.literal('overwhelmed')),
    taskId: v.string(),
    rating: v.union(v.literal('yes'), v.literal('bit'), v.literal('no')),
  }).index('by_user_and_situation', ['userId', 'situation']),

  // Small goals for one day. day = whole days since 1970 in the user's own time zone (see convex/days.ts).
  goals: defineTable({
    userId: v.id('users'),
    day: v.number(),
    text: v.string(),
    doneAt: v.optional(v.number()),
    // Picked from a weekly goal: ticking it counts one time toward that goal.
    weeklyGoalId: v.optional(v.id('weeklyGoals')),
  }).index('by_user_and_day', ['userId', 'day']),

  // How a day went, written once: when its last goal is ticked, or on a later day. seenAt: shown to them.
  // kernels: 1 when three quarters of the goals were done (before December 25, 2026: 1 for half, 2 for three quarters).
  dayResults: defineTable({
    userId: v.id('users'),
    day: v.number(),
    done: v.number(),
    total: v.number(),
    kernels: v.number(),
    seenAt: v.optional(v.number()),
  })
    .index('by_user_and_day', ['userId', 'day'])
    .index('by_user_and_seen', ['userId', 'seenAt']),

  // One row per day the character moved forward on the Goals page. Never deleted: nobody goes backward.
  // seenAt: when the hop was shown to them (missing = still to show).
  boardSteps: defineTable({
    userId: v.id('users'),
    day: v.number(),
    square: v.number(), // the square they landed on (1, 2, 3, …)
    hardDay: v.boolean(), // counted with the gentler hard-day rule (one goal is enough)
    seenAt: v.optional(v.number()),
  })
    .index('by_user_and_day', ['userId', 'day'])
    .index('by_user_and_seen', ['userId', 'seenAt']),

  // Every kernel earned or spent. key makes each reward happen once (e.g. "goals:20437", "bonus:15").
  // day: the local day it was earned for, for the day's score (goals, waking on time, routines).
  // 'checkin' is from before: check-ins no longer pay.
  kernelLedger: defineTable({
    userId: v.id('users'),
    key: v.string(),
    reason: v.union(
      v.literal('goals'),
      v.literal('wake'),
      v.literal('checkin'),
      v.literal('bonus'),
      v.literal('weekly'),
      v.literal('support'),
      v.literal('buy'),
      // A morning or evening routine.
      v.literal('morning'),
      v.literal('evening'),
    ),
    amount: v.number(),
    day: v.optional(v.number()),
  })
    .index('by_user_and_key', ['userId', 'key'])
    .index('by_user_and_day', ['userId', 'day']),

  // A morning or evening routine, once set up. days: which weekdays, Sunday first. minute: when the evening one
  // starts (the morning follows the wake-up). since: the local day it was last switched on.
  // remindedOn: the local date (YYYY-MM-DD) of the last evening notification.
  routines: defineTable({
    userId: v.id('users'),
    kind: routineKind,
    on: v.boolean(),
    days: v.array(v.boolean()),
    minute: v.optional(v.number()),
    steps: v.array(routineStep),
    since: v.optional(v.number()),
    remindedOn: v.optional(v.string()),
  })
    .index('by_user_and_kind', ['userId', 'kind'])
    .index('by_kind_and_on', ['kind', 'on']),

  // A routine played on one day. steps: as they were at the start. left and done: step ids, the current one first.
  // earned: enough was done for its kernel.
  routineRuns: defineTable({
    userId: v.id('users'),
    kind: routineKind,
    day: v.number(),
    mode: v.union(v.literal('full'), v.literal('tiny')),
    steps: v.array(routineStep),
    left: v.array(v.string()),
    done: v.array(v.string()),
    earned: v.optional(v.boolean()),
    finishedAt: v.optional(v.number()),
  }).index('by_user_and_kind_and_day', ['userId', 'kind', 'day']),

  // Goals for a week. week = the local day number of its Monday (see convex/days.ts).
  weeklyGoals: defineTable({
    userId: v.id('users'),
    week: v.number(),
    text: v.string(),
    // Times a week (missing = 1). Counted from today's goals picked from it and ticked.
    target: v.optional(v.number()),
    // When the count reached the target.
    doneAt: v.optional(v.number()),
  }).index('by_user_and_week', ['userId', 'week']),

  // One morning of someone with a wake-up time: asked at their wake time, answered by them.
  // date = their local date, YYYY-MM-DD. remindAt: when to ask again after "Not yet".
  wakeDays: defineTable({
    userId: v.id('users'),
    date: v.string(),
    askedAt: v.number(),
    answer: v.optional(v.union(v.literal('on_time'), v.literal('late'), v.literal('not_yet'))),
    answeredAt: v.optional(v.number()),
    remindAt: v.optional(v.number()),
    // No answer yet: when the next reminder goes out (every 5 minutes for an hour).
    nagAt: v.optional(v.number()),
  })
    .index('by_user_and_date', ['userId', 'date'])
    .index('by_remind_at', ['remindAt'])
    .index('by_nag_at', ['nagAt']),

  // Two buddies focusing together in the study room, on one shared timer (convex/study.ts). One row per invitation.
  // endsAt: when the running timer is up. left: seconds left while paused. Both missing = the full length.
  studyTables: defineTable({
    hostId: v.id('users'),
    guestId: v.id('users'),
    status: v.union(v.literal('invited'), v.literal('together'), v.literal('ended')),
    room: studyRoom,
    // Where the host sits; the guest has the seat next to it. Missing: the first one.
    seat: v.optional(v.number()),
    plan: studyPlan,
    mode: studyMode,
    round: v.number(),
    endsAt: v.optional(v.number()),
    left: v.optional(v.number()),
    // The last time either of them did something here: a table left behind closes by itself.
    activeAt: v.number(),
  })
    .index('by_host_and_status', ['hostId', 'status'])
    .index('by_guest_and_status', ['guestId', 'status']),

  // A buddy nudging someone who hasn't woken up yet.
  wakeNudges: defineTable({
    wakeDayId: v.id('wakeDays'),
    fromId: v.id('users'),
    toId: v.id('users'),
  })
    .index('by_wake_day', ['wakeDayId'])
    .index('by_wake_day_and_from', ['wakeDayId', 'fromId']),

  pushSubscriptions: defineTable({
    userId: v.id('users'),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  })
    .index('by_user', ['userId'])
    .index('by_endpoint', ['endpoint']),
})

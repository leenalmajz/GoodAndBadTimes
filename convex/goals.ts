import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { recountDay, settleDay } from './board'
import { dayOf, dayOfDate, dayStart, offsetMsOf, weekOf } from './days'
import { recountWeekly, weeklyProgress } from './weeklyGoals'

/** As many goals as they like: this only stops runaway lists. */
export const MAX_GOALS_PER_DAY = 50
export const MAX_GOAL_LENGTH = 80
/** How many of my own goals are remembered to offer again. */
const MAX_SAVED_GOALS = 12
/** Yesterday's goals can still be ticked until noon. */
const LATE_TICK_MS = 12 * 60 * 60 * 1000
/** When the goal reminder goes out, until they pick a time: 18:00. */
export const DEFAULT_GOAL_REMINDER = 18 * 60

const sameGoal = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

async function goalsOn(ctx: QueryCtx, userId: Id<'users'>, day: number) {
  return await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId).eq('day', day))
    .take(MAX_GOALS_PER_DAY)
}

/** My saved goals. Before goals were saved, they come from the goals I wrote recently. */
async function savedGoalsOf(ctx: QueryCtx, userId: Id<'users'>): Promise<string[]> {
  const user = await ctx.db.get('users', userId)
  if (user?.savedGoals) return user.savedGoals
  const recent = await ctx.db
    .query('goals')
    .withIndex('by_user_and_day', (q) => q.eq('userId', userId))
    .order('desc')
    .take(60)
  const out: string[] = []
  for (const g of recent) {
    if (out.length >= MAX_SAVED_GOALS) break
    if (!out.some((t) => sameGoal(t, g.text))) out.push(g.text)
  }
  return out
}

/** Today's goals, with the ones picked from this week, and goals to offer. */
export const today = query({
  // day: only so the app asks again after midnight (see src/lib/useToday.ts).
  args: { tzOffset: v.number(), day: v.optional(v.number()) },
  returns: v.union(
    v.null(),
    v.object({
      // weekly: picked from a weekly goal, with its count this week ("2 of 3").
      goals: v.array(
        v.object({
          _id: v.id('goals'),
          text: v.string(),
          done: v.boolean(),
          weekly: v.union(v.null(), v.object({ count: v.number(), target: v.number() })),
        }),
      ),
      // This week's goals not done yet and not on today's list: one tap adds them to today.
      fromWeek: v.array(
        v.object({ _id: v.id('weeklyGoals'), text: v.string(), count: v.number(), target: v.number() }),
      ),
      square: v.number(),
      // Yesterday's goals, offered as "Same as yesterday" while today has none.
      yesterday: v.array(v.string()),
      // Goals I've written before and haven't added today: one tap adds them.
      saved: v.array(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const offsetMs = offsetMsOf(args.tzOffset)
    const day = dayOf(Date.now(), offsetMs)
    const goals = await goalsOn(ctx, userId, day)
    const user = await ctx.db.get('users', userId)
    const yesterday =
      goals.length === 0 ? (await goalsOn(ctx, userId, day - 1)).filter((g) => !g.weeklyGoalId).map((g) => g.text) : []
    const week = await weeklyProgress(ctx, userId, weekOf(day))
    const weeklyOf = (id: Id<'weeklyGoals'> | undefined) => {
      const w = id && week.find((x) => x._id === id)
      return w ? { count: w.count, target: w.target } : null
    }
    return {
      goals: goals.map((g) => ({
        _id: g._id,
        text: g.text,
        done: g.doneAt !== undefined,
        weekly: weeklyOf(g.weeklyGoalId),
      })),
      fromWeek: week
        .filter((w) => !w.done && !goals.some((g) => g.weeklyGoalId === w._id))
        .map(({ _id, text, count, target }) => ({ _id, text, count, target })),
      square: user?.boardSquare ?? 0,
      yesterday: yesterday.slice(0, MAX_GOALS_PER_DAY),
      saved: (await savedGoalsOf(ctx, userId)).filter((t) => !goals.some((g) => sameGoal(g.text, t))),
    }
  },
})

/**
 * Yesterday's goals I may have forgotten to tick: the open ones, and those ticked since midnight (to undo a slip).
 * The app shows them until noon.
 */
export const forgotten = query({
  // day: only so the app asks again after midnight (see src/lib/useToday.ts).
  args: { tzOffset: v.number(), day: v.optional(v.number()) },
  returns: v.array(v.object({ _id: v.id('goals'), text: v.string(), done: v.boolean() })),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return []
    const offsetMs = offsetMsOf(args.tzOffset)
    const today = dayOf(Date.now(), offsetMs)
    const midnight = dayStart(today, offsetMs)
    return (await goalsOn(ctx, userId, today - 1))
      .filter((g) => g.doneAt === undefined || g.doneAt >= midnight)
      .map((g) => ({ _id: g._id, text: g.text, done: g.doneAt !== undefined }))
  },
})

/** One day's goals, and my saved ones to add: for picking tomorrow's in the evening routine. */
export const onDay = query({
  args: { day: v.number() },
  returns: v.union(
    v.null(),
    v.object({ goals: v.array(v.object({ _id: v.id('goals'), text: v.string() })), saved: v.array(v.string()) }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const goals = await goalsOn(ctx, userId, args.day)
    return {
      goals: goals.map((g) => ({ _id: g._id, text: g.text })),
      saved: (await savedGoalsOf(ctx, userId)).filter((t) => !goals.some((g) => sameGoal(g.text, t))),
    }
  },
})

function cleanText(text: string) {
  const t = text.trim().replace(/\s+/g, ' ')
  if (!t) throw new Error('Write a goal first')
  if (t.length > MAX_GOAL_LENGTH) throw new Error(`Keep it under ${MAX_GOAL_LENGTH} characters`)
  return t
}

/** Add a goal for today, or for tomorrow (from the evening routine; day = that local day number). */
export const add = mutation({
  args: { text: v.string(), tzOffset: v.number(), day: v.optional(v.number()) },
  returns: v.id('goals'),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const text = cleanText(args.text)
    const today = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    const day = args.day ?? today
    if (day !== today && day !== today + 1) throw new Error('Pick today or tomorrow')
    const goals = await roomToday(ctx, userId, day)
    if (goals.some((g) => sameGoal(g.text, text))) throw new Error("That's already on the list")
    // Remember it (most recent first) to offer on later days.
    const saved = [text, ...(await savedGoalsOf(ctx, userId)).filter((t) => !sameGoal(t, text))].slice(0, MAX_SAVED_GOALS)
    await ctx.db.patch('users', userId, { savedGoals: saved })
    return await ctx.db.insert('goals', { userId, day, text })
  },
})

/** Today's goals, if there's room for one more. */
async function roomToday(ctx: QueryCtx, userId: Id<'users'>, day: number) {
  const goals = await goalsOn(ctx, userId, day)
  if (goals.length >= MAX_GOALS_PER_DAY) throw new Error(`Up to ${MAX_GOALS_PER_DAY} goals a day`)
  return goals
}

/** Put one of this week's goals on today's list. Ticking it there counts once toward the week. */
export const addFromWeek = mutation({
  args: { weeklyGoalId: v.id('weeklyGoals'), tzOffset: v.number() },
  returns: v.id('goals'),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const weekly = await ctx.db.get('weeklyGoals', args.weeklyGoalId)
    if (!weekly || weekly.userId !== userId) throw new Error('Goal not found')
    const day = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    if (weekOf(day) !== weekly.week) throw new Error("That goal was for another week")
    const goals = await roomToday(ctx, userId, day)
    if (goals.some((g) => g.weeklyGoalId === weekly._id)) throw new Error("That's already on today's list")
    return await ctx.db.insert('goals', { userId, day, text: weekly.text, weeklyGoalId: weekly._id })
  },
})

/**
 * After a change to one of today's goals: count its weekly goal again, and if every goal
 * today is ticked, the day is done: write its result (shown right away) and give its kernels.
 */
async function afterChange(
  ctx: MutationCtx,
  userId: Id<'users'>,
  day: number,
  offsetMs: number,
  weeklyGoalId?: Id<'weeklyGoals'>,
) {
  if (weeklyGoalId) await recountWeekly(ctx, weeklyGoalId)
  if (day !== dayOf(Date.now(), offsetMs)) return
  const goals = await goalsOn(ctx, userId, day)
  if (goals.length > 0 && goals.every((g) => g.doneAt !== undefined)) await settleDay(ctx, userId, day)
}

/** Stop offering one of my saved goals. */
export const forgetSaved = mutation({
  args: { text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const saved = await savedGoalsOf(ctx, userId)
    await ctx.db.patch('users', userId, { savedGoals: saved.filter((t) => !sameGoal(t, args.text)) })
    return null
  },
})

/** Change a goal's words. The suggestion saved from it changes along, so a typo doesn't come back. */
export const edit = mutation({
  args: { goalId: v.id('goals'), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('goals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    const text = cleanText(args.text)
    if (text === goal.text) return null
    const others = (await goalsOn(ctx, userId, goal.day)).filter((g) => g._id !== goal._id)
    if (others.some((g) => sameGoal(g.text, text))) throw new Error("That's already on the list")
    await ctx.db.patch('goals', goal._id, { text })
    const saved = await savedGoalsOf(ctx, userId)
    if (saved.some((t) => sameGoal(t, goal.text))) {
      const renamed = saved.map((t) => (sameGoal(t, goal.text) ? text : t))
      await ctx.db.patch('users', userId, {
        savedGoals: renamed.filter((t, i) => renamed.findIndex((o) => sameGoal(o, t)) === i),
      })
    }
    return null
  },
})

/** Not today: move an open goal to tomorrow. */
export const moveToTomorrow = mutation({
  args: { goalId: v.id('goals'), tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('goals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    const offsetMs = offsetMsOf(args.tzOffset)
    const today = dayOf(Date.now(), offsetMs)
    if (goal.day !== today || goal.doneAt !== undefined) throw new Error("Only today's open goals can move")
    const tomorrow = await roomToday(ctx, userId, today + 1)
    if (tomorrow.some((g) => sameGoal(g.text, goal.text))) throw new Error("That's already on tomorrow's list")
    await ctx.db.patch('goals', goal._id, {
      day: today + 1,
      // Tomorrow is Monday: this week's goal doesn't count there.
      ...(weekOf(today + 1) !== weekOf(today) && { weeklyGoalId: undefined }),
    })
    await afterChange(ctx, userId, today, offsetMs)
    return null
  },
})

/** Bring yesterday's goals back for today, unticked. */
export const copyYesterday = mutation({
  args: { tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const day = dayOf(Date.now(), offsetMsOf(args.tzOffset))
    const existing = await goalsOn(ctx, userId, day)
    const texts = new Set(existing.map((g) => g.text))
    const room = MAX_GOALS_PER_DAY - existing.length
    const toCopy = (await goalsOn(ctx, userId, day - 1))
      .filter((g) => !g.weeklyGoalId && !texts.has(g.text))
      .slice(0, Math.max(0, room))
    for (const g of toCopy) await ctx.db.insert('goals', { userId, day, text: g.text })
    return null
  },
})

/**
 * Tick or untick a goal. Ticking the last one finishes the day (its result and kernels). Yesterday's can still be
 * ticked until noon.
 */
export const toggle = mutation({
  args: { goalId: v.id('goals'), tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('goals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    const offsetMs = offsetMsOf(args.tzOffset)
    const today = dayOf(Date.now(), offsetMs)
    const late = goal.day === today - 1 && Date.now() - dayStart(today, offsetMs) < LATE_TICK_MS
    if (goal.day < today && !late) throw new Error('That day is over')
    const done = goal.doneAt === undefined
    await ctx.db.patch('goals', goal._id, { doneAt: done ? Date.now() : undefined })
    await afterChange(ctx, userId, goal.day, offsetMs, goal.weeklyGoalId)
    if (late) await recountDay(ctx, userId, goal.day)
    return null
  },
})

/** Delete a goal. If the ones left are all ticked, that can complete the day too. */
export const remove = mutation({
  args: { goalId: v.id('goals'), tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    const goal = await ctx.db.get('goals', args.goalId)
    if (!goal || goal.userId !== userId) throw new Error('Goal not found')
    await ctx.db.delete('goals', goal._id)
    await afterChange(ctx, userId, goal.day, offsetMsOf(args.tzOffset), goal.weeklyGoalId)
    return null
  },
})

/** Turn the goal reminder on or off, and set its time (minutes after midnight, in the user's own time zone). */
export const setReminder = mutation({
  args: { on: v.boolean(), minute: v.number(), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new Error('Not signed in')
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    if (!Number.isInteger(args.minute) || args.minute < 0 || args.minute >= 24 * 60) throw new Error('Pick a time of day')
    await ctx.db.patch('users', userId, {
      goalReminderOn: args.on || undefined,
      goalReminderMinute: args.minute,
      timeZone: args.timeZone,
    })
    return null
  },
})

/** Everyone with the goal reminder on: their time, and the last date it went out. */
export const reminderTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      timeZone: v.union(v.string(), v.null()),
      minute: v.number(),
      remindedOn: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const users = await ctx.db
      .query('users')
      .withIndex('by_goal_reminder_on', (q) => q.eq('goalReminderOn', true))
      .take(1000)
    return users.map((u) => ({
      userId: u._id,
      timeZone: u.timeZone ?? null,
      minute: u.goalReminderMinute ?? DEFAULT_GOAL_REMINDER,
      remindedOn: u.goalRemindedOn ?? null,
    }))
  },
})

/** Take today's one reminder. False if it went out already, was switched off, or no goal is open. */
export const claimReminder = internalMutation({
  args: { userId: v.id('users'), date: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const user = await ctx.db.get('users', args.userId)
    if (!user?.goalReminderOn || user.goalRemindedOn === args.date) return false
    const goals = await goalsOn(ctx, args.userId, dayOfDate(args.date))
    if (!goals.some((g) => g.doneAt === undefined)) return false
    await ctx.db.patch('users', args.userId, { goalRemindedOn: args.date })
    return true
  },
})

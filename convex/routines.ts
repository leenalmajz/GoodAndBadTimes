import { type Infer, v } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, internalMutation, internalQuery, mutation, query } from './_generated/server'
import { dayOf, dayOfDate, offsetMsOf } from './days'
import { award } from './kernels'
import { requireUser } from './lib'
import {
  DEFAULT_EVENING,
  DEFAULT_STEPS,
  EVENING_EARLIEST,
  EVENING_ENDS_MS,
  EVENING_LATEST,
  MAX_STEPS,
  MAX_STEP_MINUTES,
  MAX_STEP_NAME,
} from './routineSteps'
import { routineKind, routineStep } from './routineValidators'

type Kind = Infer<typeof routineKind>

/** Tiny is suggested when the latest check-in was this low, within a day. */
const LOW_AT_OR_BELOW = 30
const DAY_MS = 24 * 60 * 60 * 1000

/** The day a routine played now counts for. An evening lasts until 5:00. */
export function routineDay(kind: Kind, now: number, tzOffset: number | undefined): number {
  return dayOf(kind === 'evening' ? now - EVENING_ENDS_MS : now, offsetMsOf(tzOffset))
}

/** A local day's weekday, Sunday = 0. (Day 0 was a Thursday.) */
const weekdayOf = (day: number) => (((day + 4) % 7) + 7) % 7

async function routineOf(ctx: QueryCtx, userId: Id<'users'>, kind: Kind): Promise<Doc<'routines'> | null> {
  return await ctx.db
    .query('routines')
    .withIndex('by_user_and_kind', (q) => q.eq('userId', userId).eq('kind', kind))
    .first()
}

async function runOf(ctx: QueryCtx, userId: Id<'users'>, kind: Kind, day: number): Promise<Doc<'routineRuns'> | null> {
  return await ctx.db
    .query('routineRuns')
    .withIndex('by_user_and_kind_and_day', (q) => q.eq('userId', userId).eq('kind', kind).eq('day', day))
    .first()
}

const isOnFor = (routine: Doc<'routines'> | null, day: number) =>
  routine !== null && routine.on && day >= (routine.since ?? 0) && routine.days[weekdayOf(day)] === true

/**
 * For the day's kernels: whether each routine's was earned, or undefined when that routine wasn't on that day
 * (then it isn't shown at all, so nobody seems to have missed something they never planned).
 */
export async function routineKernels(ctx: QueryCtx, userId: Id<'users'>) {
  const morning = await routineOf(ctx, userId, 'morning')
  const evening = await routineOf(ctx, userId, 'evening')
  return (day: number, earned: { day?: number; reason: string }[]) => {
    const got = (kind: Kind) => earned.some((k) => k.day === day && k.reason === kind)
    return {
      morning: got('morning') || (isOnFor(morning, day) ? false : undefined),
      evening: got('evening') || (isOnFor(evening, day) ? false : undefined),
    }
  }
}

const settingsView = v.object({
  on: v.boolean(),
  days: v.array(v.boolean()),
  minute: v.number(),
  steps: v.array(routineStep),
})

/** Both routines as I've set them up, or the example lists. */
export const settings = query({
  args: {},
  returns: v.union(v.null(), v.object({ morning: settingsView, evening: settingsView })),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return null
    const view = async (kind: Kind) => {
      const r = await routineOf(ctx, me, kind)
      return {
        on: r?.on ?? false,
        days: r?.days ?? Array<boolean>(7).fill(true),
        minute: r?.minute ?? DEFAULT_EVENING,
        steps: r?.steps ?? DEFAULT_STEPS[kind],
      }
    }
    return { morning: await view('morning'), evening: await view('evening') }
  },
})

/** Save a routine: on or off, its weekdays (Sunday first), when the evening starts, and its steps. */
export const save = mutation({
  args: {
    kind: routineKind,
    on: v.boolean(),
    days: v.array(v.boolean()),
    minute: v.number(),
    steps: v.array(routineStep),
    timeZone: v.string(),
    tzOffset: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    if (args.days.length !== 7) throw new Error('One choice per day of the week')
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    if (!Number.isInteger(args.minute) || args.minute < EVENING_EARLIEST || args.minute > EVENING_LATEST) {
      throw new Error('Pick a time between 15:00 and 23:55')
    }
    if (args.steps.length === 0) throw new Error('Add at least one step')
    if (args.steps.length > MAX_STEPS) throw new Error(`Up to ${MAX_STEPS} steps`)
    if (new Set(args.steps.map((s) => s.id)).size !== args.steps.length) throw new Error('Two steps are the same')
    const steps = args.steps.map((s) => {
      const name = s.name.trim().replace(/\s+/g, ' ')
      if (!name || name.length > MAX_STEP_NAME) throw new Error('Give every step a short name')
      if (s.id.length > 40 || s.emoji.length > 16) throw new Error('Invalid step')
      if (s.minutes !== undefined && (!Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > MAX_STEP_MINUTES)) {
        throw new Error(`Minutes go from 1 to ${MAX_STEP_MINUTES}`)
      }
      return { ...s, name, emoji: s.emoji.trim() || '✨' }
    })
    const existing = await routineOf(ctx, me, args.kind)
    const today = routineDay(args.kind, Date.now(), args.tzOffset)
    const fields = {
      on: args.on,
      days: args.days,
      minute: args.minute,
      steps,
      // Days before it was switched on don't count as missed.
      since: args.on ? (existing?.on ? existing.since : today) : undefined,
    }
    if (existing) await ctx.db.patch('routines', existing._id, fields)
    else await ctx.db.insert('routines', { userId: me, kind: args.kind, ...fields })
    // The evening notification goes by this.
    await ctx.db.patch('users', me, { timeZone: args.timeZone })
    return null
  },
})

/** Travelled? Keep the reminders and notifications on this phone's local time. */
export const syncTimeZone = mutation({
  args: { timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    if (args.timeZone.length > 64) throw new Error('Unknown time zone')
    await ctx.db.patch('users', me, { timeZone: args.timeZone })
    return null
  },
})

const runView = v.object({
  _id: v.id('routineRuns'),
  day: v.number(),
  mode: v.union(v.literal('full'), v.literal('tiny')),
  /** Steps still to do, the current one first. */
  left: v.array(routineStep),
  total: v.number(),
  done: v.number(),
  finished: v.boolean(),
  earned: v.boolean(),
})

const statusView = v.object({
  on: v.boolean(),
  onToday: v.boolean(),
  day: v.number(),
  minute: v.number(),
  steps: v.array(routineStep),
  run: v.union(v.null(), runView),
})

/** Both routines right now: whether they're on today, and how far I am. */
export const now = query({
  // stamp: changes when a new morning or evening begins, so an app left open asks again.
  args: { tzOffset: v.number(), stamp: v.optional(v.number()) },
  returns: v.union(v.null(), v.object({ morning: statusView, evening: statusView, suggestTiny: v.boolean() })),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return null
    const status = async (kind: Kind) => {
      const routine = await routineOf(ctx, me, kind)
      const day = routineDay(kind, Date.now(), args.tzOffset)
      const run = await runOf(ctx, me, kind, day)
      return {
        on: routine?.on ?? false,
        onToday: isOnFor(routine, day),
        day,
        minute: routine?.minute ?? DEFAULT_EVENING,
        steps: routine?.steps ?? DEFAULT_STEPS[kind],
        run: run && {
          _id: run._id,
          day: run.day,
          mode: run.mode,
          left: run.left.flatMap((id) => run.steps.find((s) => s.id === id) ?? []),
          total: run.steps.length,
          done: run.done.length,
          finished: run.finishedAt !== undefined,
          earned: run.earned === true,
        },
      }
    }
    const last = await ctx.db
      .query('moodLogs')
      .withIndex('by_user', (q) => q.eq('userId', me))
      .order('desc')
      .first()
    return {
      morning: await status('morning'),
      evening: await status('evening'),
      suggestTiny: last !== null && last.score <= LOW_AT_OR_BELOW && Date.now() - last._creationTime < DAY_MS,
    }
  },
})

/** Start today's routine, or go on with it. One that ended without its kernel can be started again. */
export const start = mutation({
  args: { kind: routineKind, mode: v.union(v.literal('full'), v.literal('tiny')), tzOffset: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const day = routineDay(args.kind, Date.now(), args.tzOffset)
    const existing = await runOf(ctx, me, args.kind, day)
    if (existing && (existing.finishedAt === undefined || existing.earned)) return null
    const all = (await routineOf(ctx, me, args.kind))?.steps ?? DEFAULT_STEPS[args.kind]
    const tiny = all.filter((s) => s.tiny)
    const steps = args.mode === 'tiny' && tiny.length > 0 ? tiny : all
    if (existing) await ctx.db.delete('routineRuns', existing._id)
    await ctx.db.insert('routineRuns', {
      userId: me,
      kind: args.kind,
      day,
      mode: args.mode,
      // As they are now: changing the routine later doesn't disturb one that's being played.
      steps,
      left: steps.map((s) => s.id),
      done: [],
    })
    return null
  },
})

/** Half the steps, or any one step of a tiny routine. */
const enough = (run: { mode: 'full' | 'tiny'; steps: unknown[] }, done: number) =>
  run.mode === 'tiny' ? done >= 1 : done * 2 >= run.steps.length

async function giveKernel(ctx: MutationCtx, run: Doc<'routineRuns'>) {
  await award(ctx, run.userId, { key: `routine-${run.kind}:${run.day}`, reason: run.kind, amount: 1, day: run.day })
}

/** Done with the current step, later (to the end, for today), or skip it. A second tap on the same step does nothing. */
export const act = mutation({
  args: {
    runId: v.id('routineRuns'),
    stepId: v.string(),
    action: v.union(v.literal('done'), v.literal('later'), v.literal('skip')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const run = await ctx.db.get('routineRuns', args.runId)
    if (!run || run.userId !== me) throw new Error('Routine not found')
    if (run.finishedAt !== undefined || run.left[0] !== args.stepId) return null
    const rest = run.left.slice(1)
    if (args.action === 'later') {
      await ctx.db.patch('routineRuns', run._id, { left: [...rest, args.stepId] })
      return null
    }
    const done = args.action === 'done' ? [...run.done, args.stepId] : run.done
    const earned = run.earned === true || enough(run, done.length)
    if (earned && !run.earned) await giveKernel(ctx, run)
    await ctx.db.patch('routineRuns', run._id, {
      left: rest,
      done,
      earned: earned || undefined,
      finishedAt: rest.length === 0 ? Date.now() : undefined,
    })
    return null
  },
})

/** The days between two local day numbers with enough of a routine done, for the suns and moons. */
export const calendar = query({
  args: { from: v.number(), to: v.number() },
  returns: v.object({ morning: v.array(v.number()), evening: v.array(v.number()) }),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return { morning: [], evening: [] }
    const days = async (kind: Kind) => {
      const runs = await ctx.db
        .query('routineRuns')
        .withIndex('by_user_and_kind_and_day', (q) =>
          q.eq('userId', me).eq('kind', kind).gte('day', args.from).lte('day', args.to),
        )
        .take(40)
      return runs.filter((r) => r.earned).map((r) => r.day)
    }
    return { morning: await days('morning'), evening: await days('evening') }
  },
})

/** Everyone with an evening routine on: when it starts, and on which weekdays (Sunday first). */
export const eveningTargets = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      timeZone: v.union(v.string(), v.null()),
      minute: v.number(),
      days: v.array(v.boolean()),
      remindedOn: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const rows = await ctx.db
      .query('routines')
      .withIndex('by_kind_and_on', (q) => q.eq('kind', 'evening').eq('on', true))
      .take(1000)
    return await Promise.all(
      rows.map(async (r) => ({
        userId: r.userId,
        timeZone: (await ctx.db.get('users', r.userId))?.timeZone ?? null,
        minute: r.minute ?? DEFAULT_EVENING,
        days: r.days,
        remindedOn: r.remindedOn ?? null,
      })),
    )
  },
})

/** Take tonight's one notification. False if it went out already, or the routine is already started. */
export const claimEvening = internalMutation({
  args: { userId: v.id('users'), date: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const routine = await routineOf(ctx, args.userId, 'evening')
    if (!routine?.on || routine.remindedOn === args.date) return false
    await ctx.db.patch('routines', routine._id, { remindedOn: args.date })
    return (await runOf(ctx, args.userId, 'evening', dayOfDate(args.date))) === null
  },
})

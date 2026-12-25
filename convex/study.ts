import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { type MutationCtx, type QueryCtx, mutation, query } from './_generated/server'
import { areLinked, characterOf, requireUser, usernameOf } from './lib'
import { type StudyPlan, isSeat, lengthOf, nextPart, nextSeat, studyMode, studyPlan, studyRoom } from './studyValidators'

/** An invitation can be accepted this long. */
const INVITE_MS = 30 * 60 * 1000
/** A table closes by itself this long after its timer was up, or after the last thing either of them did. */
const IDLE_MS = 60 * 60 * 1000
/** Inviting the same buddy again this soon doesn't send another notification. */
const PUSH_AGAIN_MS = 10 * 60 * 1000
/** A phone's clock may run a little ahead of the server's. */
const CLOCK_SLACK_MS = 1500

type Table = Doc<'studyTables'>

const closesAt = (t: Table) => Math.max(t.activeAt, t.endsAt ?? 0) + IDLE_MS

/** Where I'm sitting now: at a table I share, or one I invited someone to. */
async function myTable(ctx: QueryCtx, me: Id<'users'>): Promise<Table | null> {
  const found = [
    await ctx.db
      .query('studyTables')
      .withIndex('by_host_and_status', (q) => q.eq('hostId', me).eq('status', 'together'))
      .order('desc')
      .first(),
    await ctx.db
      .query('studyTables')
      .withIndex('by_guest_and_status', (q) => q.eq('guestId', me).eq('status', 'together'))
      .order('desc')
      .first(),
    await ctx.db
      .query('studyTables')
      .withIndex('by_host_and_status', (q) => q.eq('hostId', me).eq('status', 'invited'))
      .order('desc')
      .first(),
  ]
  return found.find((t) => t !== null && closesAt(t) > Date.now()) ?? null
}

/** Get up from every table I'm at. Invitations to me stay. */
async function leaveAll(ctx: MutationCtx, me: Id<'users'>) {
  for (const status of ['invited', 'together'] as const) {
    const hosted = await ctx.db
      .query('studyTables')
      .withIndex('by_host_and_status', (q) => q.eq('hostId', me).eq('status', status))
      .take(20)
    for (const t of hosted) await ctx.db.patch('studyTables', t._id, { status: 'ended' })
  }
  const joined = await ctx.db
    .query('studyTables')
    .withIndex('by_guest_and_status', (q) => q.eq('guestId', me).eq('status', 'together'))
    .take(20)
  for (const t of joined) await ctx.db.patch('studyTables', t._id, { status: 'ended' })
}

function checkPlan(plan: StudyPlan) {
  const ok = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max
  if (!ok(plan.focus, 90) || !ok(plan.short, 30) || !ok(plan.long, 60) || !ok(plan.rounds, 8)) {
    throw new Error('Pick other lengths')
  }
}

/** The table I'm at, with the shared timer and who sits across. Null when I'm on my own. */
export const mine = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id('studyTables'),
      buddy: v.object({ username: v.string(), character: v.number(), accessory: v.union(v.string(), v.null()) }),
      /** They sit here too. False: invited, not here yet. */
      together: v.boolean(),
      room: studyRoom,
      /** Mine: theirs is the one next to it. */
      seat: v.number(),
      plan: studyPlan,
      mode: studyMode,
      round: v.number(),
      endsAt: v.union(v.number(), v.null()),
      left: v.union(v.number(), v.null()),
      closesAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    const t = me && (await myTable(ctx, me))
    if (!t) return null
    const buddyId = t.hostId === me ? t.guestId : t.hostId
    const buddy = await ctx.db.get('users', buddyId)
    if (!buddy) return null
    return {
      _id: t._id,
      buddy: {
        username: await usernameOf(ctx, buddyId),
        character: await characterOf(ctx, buddyId),
        accessory: buddy.accessory ?? null,
      },
      together: t.status === 'together',
      room: t.room,
      seat: t.hostId === me ? (t.seat ?? 0) : nextSeat(t.seat ?? 0),
      plan: t.plan,
      mode: t.mode,
      round: t.round,
      endsAt: t.endsAt ?? null,
      left: t.left ?? null,
      closesAt: closesAt(t),
    }
  },
})

/** The newest invitation waiting for me. */
export const invitation = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id('studyTables'),
      from: v.string(),
      character: v.number(),
      room: studyRoom,
      until: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return null
    const t = await ctx.db
      .query('studyTables')
      .withIndex('by_guest_and_status', (q) => q.eq('guestId', me).eq('status', 'invited'))
      .order('desc')
      .first()
    const until = t ? t._creationTime + INVITE_MS : 0
    if (!t || until <= Date.now() || !(await areLinked(ctx, me, t.hostId))) return null
    return {
      _id: t._id,
      from: await usernameOf(ctx, t.hostId),
      character: await characterOf(ctx, t.hostId),
      room: t.room,
      until,
    }
  },
})

/** Ask a buddy to focus with me. My timer moves to the shared table as it is, running or not. */
export const invite = mutation({
  args: {
    toId: v.id('users'),
    room: studyRoom,
    seat: v.optional(v.number()),
    plan: studyPlan,
    mode: studyMode,
    round: v.number(),
    endsAt: v.union(v.number(), v.null()),
    left: v.union(v.number(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, { toId, endsAt, left, ...args }) => {
    const me = await requireUser(ctx)
    if (toId === me || !(await areLinked(ctx, me, toId))) throw new Error('You can only invite your buddies')
    checkPlan(args.plan)
    if (args.seat !== undefined && !isSeat(args.seat)) throw new Error('Pick another seat')
    const longest = lengthOf(args.plan, args.mode)
    if (!Number.isInteger(args.round) || args.round < 1 || args.round > 100) throw new Error('Reset your timer first')
    const now = Date.now()
    // Asked a moment ago: no second notification.
    const asked = await Promise.all(
      (['invited', 'ended'] as const).map((status) =>
        ctx.db
          .query('studyTables')
          .withIndex('by_host_and_status', (q) =>
            q.eq('hostId', me).eq('status', status).gt('_creationTime', now - PUSH_AGAIN_MS),
          )
          .take(50),
      ),
    )
    const recently = asked.flat().some((t) => t.guestId === toId)
    await leaveAll(ctx, me)
    await ctx.db.insert('studyTables', {
      ...args,
      hostId: me,
      guestId: toId,
      status: 'invited',
      ...(endsAt !== null && endsAt > now
        ? { endsAt: Math.min(endsAt, now + longest * 1000) }
        : left !== null && { left: Math.max(1, Math.min(longest, Math.round(left))) }),
      activeAt: now,
    })
    if (!recently) {
      await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
        userId: toId,
        title: `📚 ${await usernameOf(ctx, me)} would like to focus with you`,
        body: `There's a seat for you in the ${args.room === 'cafe' ? 'café' : 'library'}.`,
        tag: 'study-invite',
        url: '/study',
      })
    }
    return null
  },
})

/** Sit down at a buddy's table, or say not now. False: it's too late, the invitation is over. */
export const answer = mutation({
  args: { tableId: v.id('studyTables'), join: v.boolean() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const t = await ctx.db.get('studyTables', args.tableId)
    if (!t || t.guestId !== me) throw new Error('Invitation not found')
    if (t.status !== 'invited') return false
    if (!args.join) {
      await ctx.db.patch('studyTables', t._id, { status: 'ended' })
      return true
    }
    if (t._creationTime + INVITE_MS <= Date.now() || !(await areLinked(ctx, me, t.hostId))) return false
    await leaveAll(ctx, me)
    await ctx.db.patch('studyTables', t._id, { status: 'together', activeAt: Date.now() })
    return true
  },
})

/** Leave the table. The other one keeps their timer. */
export const leave = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await leaveAll(ctx, await requireUser(ctx))
    return null
  },
})

async function requireTable(ctx: MutationCtx, id: Id<'studyTables'>): Promise<Table> {
  const me = await requireUser(ctx)
  const t = await ctx.db.get('studyTables', id)
  const mineToo = t && (t.hostId === me || (t.guestId === me && t.status === 'together'))
  if (!t || !mineToo || t.status === 'ended') throw new Error('This table is closed')
  return t
}

/** The shared timer: either of them can start, pause, reset or pick a part. */
export const control = mutation({
  args: {
    tableId: v.id('studyTables'),
    action: v.union(v.literal('start'), v.literal('pause'), v.literal('reset')),
    /** With reset: go to this part. */
    mode: v.optional(studyMode),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const t = await requireTable(ctx, args.tableId)
    const now = Date.now()
    const full = lengthOf(t.plan, t.mode)
    if (args.action === 'reset') {
      await ctx.db.patch('studyTables', t._id, {
        mode: args.mode ?? t.mode,
        endsAt: undefined,
        left: undefined,
        activeAt: now,
      })
    } else if (args.action === 'start' && t.endsAt === undefined) {
      await ctx.db.patch('studyTables', t._id, { endsAt: now + (t.left ?? full) * 1000, left: undefined, activeAt: now })
    } else if (args.action === 'pause' && t.endsAt !== undefined) {
      const left = Math.max(1, Math.ceil((t.endsAt - now) / 1000))
      await ctx.db.patch('studyTables', t._id, { endsAt: undefined, left, activeAt: now })
    }
    return null
  },
})

/** Time's up: go to the next part. Both phones ask; only the first one counts. */
export const advance = mutation({
  args: { tableId: v.id('studyTables'), endsAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const t = await requireTable(ctx, args.tableId)
    const now = Date.now()
    if (t.endsAt !== args.endsAt || now < t.endsAt - CLOCK_SLACK_MS) return null
    const next = nextPart(t, t.plan)
    await ctx.db.patch('studyTables', t._id, {
      ...next,
      endsAt: t.plan.autoStart ? now + lengthOf(t.plan, next.mode) * 1000 : undefined,
      left: undefined,
    })
    return null
  },
})

/** Move to the other room or another table together, or change the lengths. A running part keeps its time. */
export const arrange = mutation({
  args: {
    tableId: v.id('studyTables'),
    room: v.optional(studyRoom),
    /** Where I go; my buddy comes along to the seat next to it. */
    seat: v.optional(v.number()),
    plan: v.optional(studyPlan),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const t = await requireTable(ctx, args.tableId)
    if (args.plan) checkPlan(args.plan)
    if (args.seat !== undefined && !isSeat(args.seat)) throw new Error('Pick another seat')
    const isHost = t.hostId === (await requireUser(ctx))
    await ctx.db.patch('studyTables', t._id, {
      ...(args.seat !== undefined && { seat: isHost ? args.seat : nextSeat(args.seat) }),
      room: args.room ?? t.room,
      plan: args.plan ?? t.plan,
      activeAt: Date.now(),
    })
    return null
  },
})

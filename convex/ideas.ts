import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { adminIds, isAdmin, requireAdmin, requireUser } from './lib'

const MAX_LENGTH = 2000
const MAX_PER_DAY = 10
const DAY_MS = 24 * 60 * 60 * 1000

const status = v.union(
  v.literal('sent'),
  v.literal('read'),
  v.literal('in_progress'),
  v.literal('declined'),
  v.literal('not_clear'),
)
const message = v.object({ _id: v.id('ideaMessages'), fromAdmin: v.boolean(), text: v.string(), at: v.number() })
// What both sides see. Never includes who wrote the idea.
const ideaView = v.object({
  _id: v.id('ideas'),
  text: v.string(),
  status,
  at: v.number(),
  messages: v.array(message),
})

function cleanText(text: string) {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Write something first')
  if (trimmed.length > MAX_LENGTH) throw new Error(`Keep it under ${MAX_LENGTH} characters`)
  return trimmed
}

const snippet = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}…` : text)

/** Tell the admins. Never says who wrote the idea. */
async function notifyAdmin(ctx: MutationCtx, title: string, text: string) {
  for (const admin of await adminIds(ctx)) {
    await ctx.scheduler.runAfter(0, internal.push.sendUserPush, { userId: admin, title, body: snippet(text), tag: 'idea-admin' })
  }
}

const STATUS_NEWS = {
  read: '👀 Your idea was read',
  in_progress: '🛠️ Your idea is in progress',
  declined: 'Your idea was declined',
  not_clear: '❓ Your idea needs a little more detail',
} as const

/** Tell whoever wrote the idea. */
async function notifyAuthor(ctx: MutationCtx, authorId: Id<'users'>, ideaId: Id<'ideas'>, title: string, body: string) {
  await ctx.scheduler.runAfter(0, internal.push.sendUserPush, {
    userId: authorId,
    title,
    body: snippet(body),
    tag: `idea-${ideaId}`,
  })
}

async function messagesOf(ctx: QueryCtx, ideaId: Id<'ideas'>) {
  const rows = await ctx.db
    .query('ideaMessages')
    .withIndex('by_idea', (q) => q.eq('ideaId', ideaId))
    .take(100)
  return rows.map((m) => ({ _id: m._id, fromAdmin: m.fromAdmin, text: m.text, at: m._creationTime }))
}

/** Whether the signed-in person is the admin (shows the ideas inbox). */
export const amAdmin = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    return me !== null && (await isAdmin(ctx, me))
  },
})

/** Send an idea. The admin sees the text only, never who wrote it. */
export const submit = mutation({
  args: { text: v.string() },
  returns: v.id('ideas'),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const text = cleanText(args.text)
    const recent = await ctx.db
      .query('ideas')
      .withIndex('by_author', (q) => q.eq('authorId', me).gte('_creationTime', Date.now() - DAY_MS))
      .take(MAX_PER_DAY)
    if (recent.length >= MAX_PER_DAY) throw new Error("You've sent a lot of ideas today. Thank you! Try again tomorrow.")
    const id = await ctx.db.insert('ideas', { authorId: me, text, status: 'sent' })
    await notifyAdmin(ctx, '💡 New idea for Purple Corn', text)
    return id
  },
})

/** My ideas, newest first, with where each one is at. */
export const mine = query({
  args: {},
  returns: v.array(ideaView),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null) return []
    const ideas = await ctx.db
      .query('ideas')
      .withIndex('by_author', (q) => q.eq('authorId', me))
      .order('desc')
      .take(50)
    return await Promise.all(
      ideas.map(async (idea) => ({
        _id: idea._id,
        text: idea.text,
        status: idea.status,
        at: idea._creationTime,
        messages: await messagesOf(ctx, idea._id),
      })),
    )
  },
})

/** Answer the admin's question about my idea. */
export const reply = mutation({
  args: { ideaId: v.id('ideas'), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireUser(ctx)
    const idea = await ctx.db.get('ideas', args.ideaId)
    if (!idea || idea.authorId !== me) throw new Error('Idea not found')
    const text = cleanText(args.text)
    await ctx.db.insert('ideaMessages', { ideaId: idea._id, fromAdmin: false, text })
    await notifyAdmin(ctx, '💬 Someone answered about their idea', text)
    return null
  },
})

/** Admin: every idea, newest first, without who wrote it. */
export const inbox = query({
  args: {},
  returns: v.array(ideaView),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    const ideas = await ctx.db.query('ideas').order('desc').take(200)
    return await Promise.all(
      ideas.map(async (idea) => ({
        _id: idea._id,
        text: idea.text,
        status: idea.status,
        at: idea._creationTime,
        messages: await messagesOf(ctx, idea._id),
      })),
    )
  },
})

/** Admin: ideas and replies that came in since the inbox was last open, for the red number. */
export const newCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await requireUser(ctx).catch(() => null)
    if (me === null || !(await isAdmin(ctx, me))) return 0
    const seenAt = (await ctx.db.get('users', me))?.ideasSeenAt ?? 0
    const ideas = await ctx.db.query('ideas').order('desc').take(200)
    let count = 0
    for (const idea of ideas) {
      // Never opened since this was added: ideas already read don't count again.
      if (idea._creationTime > seenAt && (seenAt > 0 || idea.status === 'sent')) {
        count++
        continue
      }
      const last = (await messagesOf(ctx, idea._id)).at(-1)
      if (last && !last.fromAdmin && last.at > seenAt) count++
    }
    return count
  },
})

/** Admin: the inbox is on screen, showing everything up to `at`. */
export const markSeen = mutation({
  args: { at: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireAdmin(ctx)
    const seenAt = (await ctx.db.get('users', me))?.ideasSeenAt ?? 0
    const at = Math.min(args.at, Date.now())
    if (at > seenAt) await ctx.db.patch('users', me, { ideasSeenAt: at })
    return null
  },
})

/** Admin: opening the inbox marks new ideas "read". */
export const markAllRead = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireAdmin(ctx)
    const ideas = await ctx.db.query('ideas').order('desc').take(200)
    for (const idea of ideas) {
      if (idea.status !== 'sent') continue
      await ctx.db.patch('ideas', idea._id, { status: 'read' })
      await notifyAuthor(ctx, idea.authorId, idea._id, STATUS_NEWS.read, idea.text)
    }
    return null
  },
})

/** Admin: in progress, declined or not clear. */
export const setStatus = mutation({
  args: {
    ideaId: v.id('ideas'),
    status: v.union(v.literal('in_progress'), v.literal('declined'), v.literal('not_clear')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const idea = await ctx.db.get('ideas', args.ideaId)
    if (!idea) throw new Error('Idea not found')
    if (idea.status === args.status) return null
    await ctx.db.patch('ideas', idea._id, { status: args.status })
    await notifyAuthor(ctx, idea.authorId, idea._id, STATUS_NEWS[args.status], idea.text)
    return null
  },
})

/** Admin: send a message to whoever wrote the idea, without knowing who that is. */
export const adminMessage = mutation({
  args: { ideaId: v.id('ideas'), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx)
    const idea = await ctx.db.get('ideas', args.ideaId)
    if (!idea) throw new Error('Idea not found')
    const text = cleanText(args.text)
    await ctx.db.insert('ideaMessages', { ideaId: idea._id, fromAdmin: true, text })
    await notifyAuthor(ctx, idea.authorId, idea._id, '💬 The admin sent you a message about your idea', text)
    return null
  },
})

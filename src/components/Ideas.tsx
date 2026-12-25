import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Doc, Id } from '../../convex/_generated/dataModel'

export type IdeasScreen = 'write-idea' | 'my-ideas' | 'ideas-admin'

type Status = Doc<'ideas'>['status']
type Message = { _id: Id<'ideaMessages'>; fromAdmin: boolean; text: string; at: number }

const STATUS: Record<Status, { label: string; tone: string }> = {
  sent: { label: '📨 Sent, not read yet', tone: 'waiting' },
  read: { label: '👀 Read by admin', tone: 'waiting' },
  in_progress: { label: '🛠️ In progress', tone: 'good' },
  declined: { label: '🙅 Idea declined', tone: 'no' },
  not_clear: { label: '❓ Not clear yet', tone: 'ask' },
}

const ANONYMOUS = '🔒 Anonymous: the admin sees your idea, never your name.'

const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

function StatusPill({ status }: { status: Status }) {
  return <span className={`idea-status idea-${STATUS[status].tone}`}>{STATUS[status].label}</span>
}

/** Needs an answer from the person who wrote the idea: the admin wrote last. */
function waitingOnMe(idea: { status: Status; messages: Message[] }) {
  return idea.status === 'not_clear' && idea.messages.at(-1)?.fromAdmin === true
}

/** Under the tiles on both toolkit screens: write an idea, see their status, and (admin) the inbox. */
export function IdeasBar({ onOpen }: { onOpen: (screen: IdeasScreen) => void }) {
  const mine = useQuery(api.ideas.mine)
  const amAdmin = useQuery(api.ideas.amAdmin)
  const newIdeas = useQuery(api.ideas.newCount, amAdmin ? {} : 'skip') ?? 0
  if (mine === undefined) return null
  const toAnswer = mine.filter(waitingOnMe).length

  return (
    <section className="card ideas-bar">
      <h2>Ideas for Purple Corn</h2>
      <p className="muted small">Something that would help? Tell us. {ANONYMOUS}</p>
      <button type="button" className="secondary" onClick={() => onOpen('write-idea')}>
        💡 {mine.length > 0 ? 'Write another idea' : 'Write an idea'}
      </button>
      {mine.length > 0 && (
        <button type="button" className="secondary with-badge" onClick={() => onOpen('my-ideas')}>
          📋 See your ideas' status
          {toAnswer > 0 && (
            <span className="badge" aria-label={`${toAnswer} waiting for your answer`}>
              {toAnswer}
            </span>
          )}
        </button>
      )}
      {amAdmin && (
        <button type="button" className="primary with-badge" onClick={() => onOpen('ideas-admin')}>
          🛠️ Ideas inbox (admin)
          {newIdeas > 0 && (
            <span className="badge" aria-label={`${newIdeas} new`}>
              {newIdeas}
            </span>
          )}
        </button>
      )}
    </section>
  )
}

export function WriteIdea({ onBack, onOpen }: { onBack: () => void; onOpen: (screen: IdeasScreen) => void }) {
  const submit = useMutation(api.ideas.submit)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section className="card">
        <h1>💡 Write an idea</h1>
        <p className="muted small">What would make Purple Corn better for you, on good days or bad ones?</p>
        <p className="idea-anon">{ANONYMOUS}</p>
        {sent ? (
          <div className="idea-sent">
            <p>Thank you! Your idea was sent anonymously 💜</p>
            <button type="button" className="primary" onClick={() => onOpen('my-ideas')}>
              📋 See your ideas' status
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setSent(false)
                setText('')
              }}
            >
              💡 Write another idea
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setError(null)
              try {
                await submit({ text })
                setSent(true)
              } catch {
                setError("Couldn't send it. Check your connection, or try again tomorrow if you've sent a lot today.")
              } finally {
                setBusy(false)
              }
            }}
          >
            <label className="field">
              <span>Your idea</span>
              <textarea
                value={text}
                maxLength={2000}
                rows={5}
                onChange={(e) => setText(e.target.value)}
                placeholder="It would help me if…"
              />
            </label>
            {error && <p className="error small">{error}</p>}
            <button type="submit" className="primary" disabled={busy || !text.trim()}>
              {busy ? 'Sending…' : 'Send anonymously'}
            </button>
          </form>
        )}
      </section>
    </main>
  )
}

/** The messages under an idea, and a box to write the next one. */
function Thread({
  messages,
  mine,
  onSend,
  placeholder,
}: {
  messages: Message[]
  mine: 'admin' | 'author'
  onSend?: (text: string) => Promise<unknown>
  placeholder: string
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  return (
    <div className="idea-thread">
      {messages.map((m) => {
        const fromMe = (mine === 'admin') === m.fromAdmin
        return (
          <p key={m._id} className={fromMe ? 'idea-msg idea-msg-me' : 'idea-msg'}>
            <span className="idea-msg-who">{m.fromAdmin ? 'Admin' : mine === 'admin' ? 'Them' : 'You'}</span>
            {m.text}
          </p>
        )
      })}
      {onSend && (
        <form
          className="idea-reply"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(false)
            try {
              await onSend(text)
              setText('')
            } catch {
              setError(true)
            } finally {
              setBusy(false)
            }
          }}
        >
          <textarea value={text} maxLength={2000} rows={2} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
          {error && <p className="error small">Couldn't send it. Try again.</p>}
          <button type="submit" className="small-button primary-small" disabled={busy || !text.trim()}>
            {busy ? 'Sending…' : 'Send'}
          </button>
        </form>
      )}
    </div>
  )
}

export function MyIdeas({ onBack, onOpen }: { onBack: () => void; onOpen: (screen: IdeasScreen) => void }) {
  const ideas = useQuery(api.ideas.mine)
  const reply = useMutation(api.ideas.reply)

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>📋 Your ideas</h1>
        <p className="idea-anon">{ANONYMOUS}</p>
      </section>
      <button type="button" className="secondary" onClick={() => onOpen('write-idea')}>
        💡 Write another idea
      </button>
      {ideas === undefined ? (
        <p className="muted">Loading…</p>
      ) : ideas.length === 0 ? (
        <p className="muted">No ideas yet.</p>
      ) : (
        ideas.map((idea) => (
          <section key={idea._id} className={waitingOnMe(idea) ? 'card idea-card highlight-card' : 'card idea-card'}>
            <div className="idea-head">
              <StatusPill status={idea.status} />
              <span className="muted small">{day(idea.at)}</span>
            </div>
            <p className="idea-text">{idea.text}</p>
            {idea.status === 'not_clear' && idea.messages.length === 0 && (
              <p className="muted small">The admin didn't understand it fully. Add a little more detail:</p>
            )}
            {(idea.messages.length > 0 || idea.status === 'not_clear') && (
              <Thread
                messages={idea.messages}
                mine="author"
                onSend={idea.status === 'not_clear' ? (text) => reply({ ideaId: idea._id, text }) : undefined}
                placeholder="Answer the admin…"
              />
            )}
          </section>
        ))
      )}
    </main>
  )
}

const ADMIN_ACTIONS = [
  { status: 'in_progress', label: '🛠️ In progress' },
  { status: 'declined', label: '🙅 Declined' },
  { status: 'not_clear', label: '❓ Not clear' },
] as const

export function IdeasAdmin({ onBack }: { onBack: () => void }) {
  const ideas = useQuery(api.ideas.inbox)
  const markAllRead = useMutation(api.ideas.markAllRead)
  const setStatus = useMutation(api.ideas.setStatus)
  const adminMessage = useMutation(api.ideas.adminMessage)
  const markSeen = useMutation(api.ideas.markSeen)
  const unread = ideas?.some((i) => i.status === 'sent') ?? false
  const newest = Math.max(0, ...(ideas ?? []).flatMap((i) => [i.at, ...i.messages.map((m) => m.at)]))

  // Seeing an idea here marks it "read" for whoever wrote it.
  useEffect(() => {
    if (unread) void markAllRead()
  }, [unread, markAllRead])

  // Everything shown here has been seen, also what arrives while it's open: no red number for it any more.
  useEffect(() => {
    if (newest > 0) void markSeen({ at: newest })
  }, [newest, markSeen])

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>🛠️ Ideas inbox</h1>
        <p className="muted small">Ideas are anonymous: you never see who wrote them. Messages go back to whoever did.</p>
      </section>
      {ideas === undefined ? (
        <p className="muted">Loading…</p>
      ) : ideas.length === 0 ? (
        <p className="muted">No ideas yet.</p>
      ) : (
        ideas.map((idea) => (
          <section key={idea._id} className="card idea-card">
            <div className="idea-head">
              <StatusPill status={idea.status} />
              <span className="muted small">{day(idea.at)}</span>
            </div>
            <p className="idea-text">{idea.text}</p>
            <div className="row-actions idea-actions">
              {ADMIN_ACTIONS.map((a) => (
                <button
                  key={a.status}
                  type="button"
                  className={idea.status === a.status ? 'small-button primary-small' : 'small-button'}
                  aria-pressed={idea.status === a.status}
                  onClick={() => void setStatus({ ideaId: idea._id, status: a.status })}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {(idea.messages.length > 0 || idea.status === 'not_clear') && (
              <Thread
                messages={idea.messages}
                mine="admin"
                onSend={(text) => adminMessage({ ideaId: idea._id, text })}
                placeholder="Ask what they mean…"
              />
            )}
          </section>
        ))
      )}
    </main>
  )
}

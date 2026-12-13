import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'

type Message = FunctionReturnType<typeof api.videoMessages.inbox>['cards'][number]

const OPEN_ANIMATION_MS = 900

/** Clapperboards to swipe between; tap one to open it and watch the video. */
export function OpenVideos({ onBack }: { onBack: () => void }) {
  const inbox = useQuery(api.videoMessages.inbox)
  const open = useMutation(api.videoMessages.open)
  const [active, setActive] = useState(0)
  const [opening, setOpening] = useState<Id<'videoMessages'> | null>(null)
  const [watching, setWatching] = useState<Id<'videoMessages'> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const railRef = useRef<HTMLDivElement>(null)

  if (!inbox) return <main className="screen center muted">Loading…</main>

  const messages = inbox.cards
  const current = watching ? messages.find((m) => m._id === watching) : undefined
  if (current?.opened && current.videoUrl) {
    return <Watch message={current} onClose={() => setWatching(null)} />
  }

  if (messages.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card center-text">
          <p className="feed-emoji">🎬</p>
          <h1>No video messages yet</h1>
          <p className="muted">When your buddies record one for you, it'll wait here.</p>
        </section>
      </main>
    )
  }

  const tap = async (m: Message) => {
    if (m.opened) {
      setWatching(m._id)
      return
    }
    if (!inbox.canOpen || opening) return
    setError(null)
    setOpening(m._id)
    try {
      await Promise.all([open({ messageId: m._id }), new Promise((r) => setTimeout(r, OPEN_ANIMATION_MS))])
      setWatching(m._id)
    } catch {
      setError("Couldn't open it. Check your connection and try again.")
    } finally {
      setOpening(null)
    }
  }

  return (
    <main className="screen checkin post-screen">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section className="center-text">
        <h1>Video messages</h1>
        <p className="muted small">
          {messages.length === 1 ? 'Someone recorded something for you.' : 'Swipe to pick which one to watch.'}
        </p>
      </section>

      {!inbox.canOpen && (
        <p className="small center-text muted">
          These are saved for your hardest moments. They open after a check-in at the very bottom of the scale.
        </p>
      )}

      <div
        className="envelope-rail clapper-rail"
        ref={railRef}
        onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {messages.map((m) => {
          const isOpen = m.opened || opening === m._id
          return (
            <div key={m._id} className="envelope-slide clapper-slide">
              <button
                type="button"
                className={`clapper${isOpen ? ' open' : ''}`}
                onClick={() => void tap(m)}
                disabled={!m.opened && !inbox.canOpen}
                aria-label={m.opened ? `Watch again: video from ${m.fromName}` : `Open video from ${m.fromName}`}
              >
                <span className="clapper-arm" />
                <span className="clapper-hinge-bar" />
                <span className="clapper-slate">
                  <span className="slate-row">
                    <span className="slate-label">FROM</span>
                    <span className="slate-from">{m.fromName}</span>
                  </span>
                  <span className="slate-grid">
                    <span>
                      <span className="slate-label">SCENE</span> for you
                    </span>
                    <span>
                      <span className="slate-label">TAKE</span> 1
                    </span>
                    <span>
                      <span className="slate-label">DATE</span>{' '}
                      {new Date(m.sentAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                    </span>
                  </span>
                  <span className="slate-cta">{m.opened ? '▶ Watch again' : 'Press to open'}</span>
                </span>
              </button>
            </div>
          )
        })}
      </div>

      {messages.length > 1 && (
        <div className="dots">
          {messages.map((m, i) => (
            <button
              key={m._id}
              type="button"
              className={`dot${i === active ? ' active' : ''}${m.opened ? '' : ' unread'}`}
              aria-label={`Video ${i + 1} from ${m.fromName}`}
              onClick={() => {
                const rail = railRef.current
                if (rail) rail.scrollTo({ left: i * rail.clientWidth, behavior: 'smooth' })
              }}
            />
          ))}
        </div>
      )}
      {error && <p className="error small center-text">{error}</p>}
    </main>
  )
}

function Watch({ message, onClose }: { message: Message; onClose: () => void }) {
  return (
    <main className="screen checkin">
      <section className="center-text">
        <h1>From {message.fromName} 💜</h1>
        {message.prompt && <p className="muted small">“{message.prompt}”</p>}
      </section>
      <video className="clip-preview reveal" src={message.videoUrl} controls autoPlay playsInline />
      <button type="button" className="secondary" onClick={onClose}>
        Back to video messages
      </button>
    </main>
  )
}

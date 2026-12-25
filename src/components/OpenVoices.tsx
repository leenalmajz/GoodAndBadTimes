import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useLock } from '../lib/useLock'
import { useOpenedFile, useOpenedJson } from '../lib/useOpened'
import { DeleteButton } from './DeleteButton'
import { lockFile, lockText } from '../lib/lockOlder'
import { LockOlder } from './LockOlder'
import { LockedNote, UnlockForm } from './PrivateLock'

type Message = FunctionReturnType<typeof api.videoMessages.inbox>['cards'][number]

const OPEN_ANIMATION_MS = 900
const shortDate = (ms: number) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' })
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** A cassette tape. `spinning` turns the reels. */
function Cassette({ from, date, spinning = false }: { from: string; date: number; spinning?: boolean }) {
  return (
    <span className={`cassette${spinning ? ' spinning' : ''}`} aria-hidden="true">
      <span className="screw tl" />
      <span className="screw tr" />
      <span className="screw bl" />
      <span className="screw br" />
      <span className="cassette-label">
        <span className="cassette-side">A</span>
        <span className="cassette-from">for you · from {from}</span>
        <span className="cassette-date">{shortDate(date)}</span>
      </span>
      <span className="cassette-window">
        <span className="tape-reel" />
        <span className="tape-strip" />
        <span className="tape-reel" />
      </span>
      <span className="cassette-bottom">
        <span />
        <span />
      </span>
    </span>
  )
}

/** Cassettes in their cases to swipe between; tap one to open it and listen. */
export function OpenVoices({ onBack }: { onBack: () => void }) {
  const inbox = useQuery(api.videoMessages.inbox)
  const open = useMutation(api.videoMessages.open)
  const lockMessage = useMutation(api.videoMessages.lock)
  const generateUploadUrl = useMutation(api.videoMessages.generateUploadUrl)
  const lock = useLock()
  const [active, setActive] = useState(0)
  const [opening, setOpening] = useState<Id<'videoMessages'> | null>(null)
  const [listening, setListening] = useState<Id<'videoMessages'> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const railRef = useRef<HTMLDivElement>(null)

  if (!inbox) return <main className="screen center muted">Loading…</main>

  const messages = inbox.cards
  const current = listening ? messages.find((m) => m._id === listening) : undefined
  if (current?.opened && current.mediaUrl) {
    return <OpenedMessage key={current._id} message={current} lock={lock} onClose={() => setListening(null)} />
  }

  if (messages.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card center-text">
          <p className="feed-emoji">📼</p>
          <h1>No voice messages yet</h1>
          <p className="muted">When your buddies record one for you, it'll wait here.</p>
        </section>
      </main>
    )
  }

  const tap = async (m: Message) => {
    if (m.opened) {
      setListening(m._id)
      return
    }
    if (!inbox.canOpen || opening) return
    setError(null)
    setOpening(m._id)
    try {
      await Promise.all([open({ messageId: m._id }), new Promise((r) => setTimeout(r, OPEN_ANIMATION_MS))])
      setListening(m._id)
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
        <h1>Voice messages</h1>
        <p className="muted small">{messages.length === 1 ? 'Someone recorded something for you.' : 'Swipe to pick a tape.'}</p>
      </section>

      {!inbox.canOpen && (
        <p className="small center-text muted">
          These are saved for your hardest moments. They open after a check-in at “Really struggling” or lower.
        </p>
      )}

      <div
        className="envelope-rail"
        ref={railRef}
        onScroll={(e) => setActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {messages.map((m) => {
          const isOpen = m.opened || opening === m._id
          return (
            <div key={m._id} className="envelope-slide tape-slide">
              <button
                type="button"
                className={`tape-case${isOpen ? ' open' : ''}`}
                onClick={() => void tap(m)}
                disabled={!m.opened && !inbox.canOpen}
                aria-label={m.opened ? `Listen again: voice message from ${m.fromName}` : `Open voice message from ${m.fromName}`}
              >
                <Cassette from={m.fromName} date={m.sentAt} />
                <span className="tape-case-lid" />
                <span className="tape-cta">
                  {m.opened ? (m.kind === 'video' ? '▶ Watch again' : '▶ Listen again') : 'Press to open'}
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
              aria-label={`Message ${i + 1} from ${m.fromName}`}
              onClick={() => {
                const rail = railRef.current
                if (rail) rail.scrollTo({ left: i * rail.clientWidth, behavior: 'smooth' })
              }}
            />
          ))}
        </div>
      )}
      {error && <p className="error small center-text">{error}</p>}
      {lock.state === 'closed' && <UnlockForm />}
      <LockOlder
        items={messages.filter((m) => m.opened && m.sealed === undefined && m.mediaUrl)}
        one="message"
        many="messages"
        lock={lock}
        lockOne={async (m, publicKey, keys) => {
          const sealed = await lockText({ prompt: m.prompt }, publicKey, keys)
          const mediaId = await lockFile(m.mediaUrl!, await generateUploadUrl(), publicKey)
          await lockMessage({ messageId: m._id, sealed, mediaId })
        }}
      />
    </main>
  )
}

/** A message, opened on this phone first when it's locked. */
function OpenedMessage({
  message,
  lock,
  onClose,
}: {
  message: Message
  lock: ReturnType<typeof useLock>
  onClose: () => void
}) {
  const locked = message.sealed !== undefined
  const text = useOpenedJson<{ prompt: string }>(message.sealed, lock.keys)
  const media = useOpenedFile(message.mediaUrl, locked, lock.keys)
  if (media.is === 'open') {
    const ready = {
      ...message,
      mediaUrl: media.value,
      prompt: locked ? (text.is === 'open' ? text.value.prompt : undefined) : message.prompt,
    }
    return message.kind === 'video' ? (
      <Watch message={ready} onClose={onClose} />
    ) : (
      <Listen message={ready} onClose={onClose} />
    )
  }
  return (
    <main className="screen checkin">
      <section className="center-text">
        <h1>From {message.fromName} 💜</h1>
        {media.is === 'wait' && <p className="muted">Opening it for you…</p>}
        {media.is === 'failed' && (
          <p className="error small" role="alert">
            Couldn’t load it. Check your connection and try again.
          </p>
        )}
      </section>
      {media.is === 'locked' && (lock.state === 'closed' ? <UnlockForm /> : <LockedNote />)}
      <button type="button" className="secondary" onClick={onClose}>
        Back to voice messages
      </button>
    </main>
  )
}

function Listen({ message, onClose }: { message: Message; onClose: () => void }) {
  const remove = useMutation(api.videoMessages.remove)
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const known = Number.isFinite(duration) && duration > 0

  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (a.paused) void a.play().catch(() => {})
    else a.pause()
  }

  return (
    <main className="screen checkin tape-player">
      <section className="center-text">
        <h1>From {message.fromName} 💜</h1>
        {message.prompt && <p className="muted">“{message.prompt}”</p>}
      </section>
      <div className="tape-deck reveal">
        <Cassette from={message.fromName} date={message.sentAt} spinning={playing} />
      </div>
      <audio
        ref={audio}
        src={message.mediaUrl}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
      />
      <div className="tape-controls">
        <button type="button" className="tape-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <div className="tape-progress">
          <input
            type="range"
            min={0}
            max={known ? duration : 1}
            step={0.1}
            value={known ? time : 0}
            disabled={!known}
            onChange={(e) => {
              if (audio.current) audio.current.currentTime = Number(e.target.value)
            }}
            aria-label="Position"
          />
          <span className="muted small">
            {clock(time)}
            {known ? ` / ${clock(duration)}` : ''}
          </span>
        </div>
      </div>
      <button type="button" className="secondary" onClick={onClose}>
        Back to voice messages
      </button>
      <DeleteButton what="message" onDelete={() => remove({ messageId: message._id })} />
    </main>
  )
}

/** Older messages were videos. */
function Watch({ message, onClose }: { message: Message; onClose: () => void }) {
  const remove = useMutation(api.videoMessages.remove)
  return (
    <main className="screen checkin">
      <section className="center-text">
        <h1>From {message.fromName} 💜</h1>
        {message.prompt && <p className="muted small">“{message.prompt}”</p>}
      </section>
      <video className="clip-preview reveal" src={message.mediaUrl} controls autoPlay playsInline />
      <button type="button" className="secondary" onClick={onClose}>
        Back to voice messages
      </button>
      <DeleteButton what="message" onDelete={() => remove({ messageId: message._id })} />
    </main>
  )
}

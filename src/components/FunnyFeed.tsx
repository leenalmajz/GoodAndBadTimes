import { useMutation, useQuery } from 'convex/react'
import { type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { CornButton } from './CornButton'

/** A number from a string and a seed (FNV-1a), for shuffling in an order that stays put. */
function hash(text: string, seed: number) {
  let h = 2166136261 ^ seed
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Send a command to a YouTube embed (needs enablejsapi=1). */
function ytCommand(frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*')
}

/** 75 → "1:15". */
function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * A seek bar to drag to the part you want. Works upright and rotated: it follows the
 * bar's long side on screen, so dragging along it is right either way.
 */
function Scrubber({
  current,
  duration,
  onSeek,
}: {
  current: number
  duration: number
  onSeek: (seconds: number, done: boolean) => void
}) {
  const [dragAt, setDragAt] = useState<number | null>(null)
  const shown = dragAt ?? current
  const fraction = duration > 0 ? Math.min(1, shown / duration) : 0

  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = r.height > r.width ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width
    return Math.min(1, Math.max(0, f)) * duration
  }

  return (
    <div className="reel-seek">
      <span className="reel-time">{clock(shown)}</span>
      <div
        className="reel-seek-bar"
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${clock(shown)} of ${clock(duration)}`}
        onPointerDown={(e) => {
          if (duration <= 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const t = at(e)
          setDragAt(t)
          onSeek(t, false)
        }}
        onPointerMove={(e) => {
          if (dragAt === null) return
          const t = at(e)
          setDragAt(t)
          onSeek(t, false)
        }}
        onPointerUp={(e) => {
          if (dragAt === null) return
          onSeek(at(e), true)
          setDragAt(null)
        }}
        onPointerCancel={() => setDragAt(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -5 : 0
          if (step && duration > 0) {
            e.preventDefault()
            onSeek(Math.min(duration, Math.max(0, current + step)), true)
          }
        }}
      >
        <div className="reel-seek-track">
          <div className="reel-seek-fill" style={{ width: `${fraction * 100}%` }} />
          <div className="reel-seek-thumb" style={{ left: `${fraction * 100}%` }} />
        </div>
      </div>
      <span className="reel-time">{clock(duration)}</span>
    </div>
  )
}

/** Four corners pointing out (full screen) or in (exit). */
function FullScreenIcon({ exit }: { exit: boolean }) {
  const d = exit
    ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'
    : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

/** A full-screen, swipeable feed of funny videos, one per screen. */
export function FunnyFeed({
  resting,
  onBack,
  onOpenBuddies,
}: {
  /** The rest reminder is open: hold the video until it's closed. */
  resting: boolean
  onBack: () => void
  onOpenBuddies: () => void
}) {
  const results = useQuery(api.videos.all)
  // A new order every time the feed opens or the page is refreshed, with videos already
  // watched for 20 seconds at the back. Sorting by a hash (not reshuffling), and keeping each
  // video's "watched" as it was when the feed opened, keeps the order steady while watching.
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const [watchedAtOpen] = useState(() => new Map<Id<'funnyVideos'>, boolean>())
  const shuffled = useMemo(() => {
    const list = results ?? []
    for (const v of list) if (!watchedAtOpen.has(v._id)) watchedAtOpen.set(v._id, v.watched)
    const later = (id: Id<'funnyVideos'>) => (watchedAtOpen.get(id) ? 1 : 0)
    return list.slice().sort((a, b) => later(a._id) - later(b._id) || hash(a._id, seed) - hash(b._id, seed))
  }, [results, seed, watchedAtOpen])
  const hide = useMutation(api.videos.hide)
  const markWatched = useMutation(api.videos.markWatched)
  const markedWatched = useRef(new Set<Id<'funnyVideos'>>())
  const [hidden, setHidden] = useState<Set<Id<'funnyVideos'>>>(new Set())
  const [active, setActive] = useState(0)
  const [soundOn, setSoundOn] = useState(false)
  const [paused, setPaused] = useState(false)
  const [rotated, setRotated] = useState(false)
  const [progress, setProgress] = useState({ current: 0, duration: 0 })
  const feedRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const videos = shuffled.filter((v) => !hidden.has(v._id))
  const activeVideo = videos[active]

  // 20 seconds in (or nearly the end of a shorter clip) counts as watched.
  useEffect(() => {
    if (!activeVideo || activeVideo.watched || markedWatched.current.has(activeVideo._id)) return
    const enough = progress.duration > 0 ? Math.min(20, progress.duration - 1) : 20
    if (progress.current >= enough) {
      markedWatched.current.add(activeVideo._id)
      void markWatched({ videoId: activeVideo._id })
    }
  }, [activeVideo, progress, markWatched])

  // Track which reel is on screen.
  useEffect(() => {
    const root = feedRef.current
    if (!root) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(Number((entry.target as HTMLElement).dataset.index))
            setPaused(false)
            setRotated(false)
            setProgress({ current: 0, duration: 0 })
          }
        }
      },
      { root, threshold: 0.6 },
    )
    root.querySelectorAll('[data-index]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [videos.length])

  // The player reports where it is (after we say we're listening, on load).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || typeof e.data !== 'string') return
      let data: { event?: string; info?: { currentTime?: unknown; duration?: unknown } }
      try {
        data = JSON.parse(e.data)
      } catch {
        return
      }
      // No captions: switch them off as soon as the player is ready.
      if (data.event === 'onReady') {
        ytCommand(frameRef.current, 'unloadModule', ['captions'])
        ytCommand(frameRef.current, 'unloadModule', ['cc'])
        return
      }
      const info = data.info
      if (!info || (data.event !== 'infoDelivery' && data.event !== 'initialDelivery')) return
      setProgress((prev) => ({
        current: typeof info.currentTime === 'number' ? info.currentTime : prev.current,
        duration: typeof info.duration === 'number' && info.duration > 0 ? info.duration : prev.duration,
      }))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const onSeek = (seconds: number, done: boolean) => {
    setProgress((prev) => ({ ...prev, current: seconds }))
    ytCommand(frameRef.current, 'seekTo', [seconds, done])
  }

  useEffect(() => {
    const frame = frameRef.current
    if (!resting || paused) return
    ytCommand(frame, 'pauseVideo')
    return () => ytCommand(frame, 'playVideo')
  }, [resting, paused])

  // Videos start muted (browsers only autoplay muted); a tap turns sound on.
  const onTap = () => {
    const frame = frameRef.current
    if (!soundOn) {
      ytCommand(frame, 'unMute')
      ytCommand(frame, 'setVolume', [100])
      ytCommand(frame, 'playVideo')
      setSoundOn(true)
      setPaused(false)
    } else if (paused) {
      ytCommand(frame, 'playVideo')
      setPaused(false)
    } else {
      ytCommand(frame, 'pauseVideo')
      setPaused(true)
    }
  }

  let content
  if (results === undefined) {
    content = <div className="feed-message">Loading funny videos…</div>
  } else if (videos.length === 0) {
    content = (
      <div className="feed-message">
        <p className="feed-emoji">🙈</p>
        <h2>No funny videos yet</h2>
        <p className="muted">Ask your buddy to send some from “Support someone”.</p>
      </div>
    )
  } else {
    content = (
      <div className={rotated ? 'feed feed-locked' : 'feed'} ref={feedRef}>
        {videos.map((v, i) => (
          <section key={v._id} className="reel" data-index={i} aria-label={v.title}>
            {/* Turned sideways as one piece, so the video keeps playing when it rotates. */}
            <div className={i === active && rotated ? 'reel-stage rotated' : 'reel-stage'}>
              {i === active ? (
                <iframe
                  ref={frameRef}
                  src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1&mute=1&playsinline=1&controls=0&rel=0&loop=1&playlist=${v.youtubeId}&enablejsapi=1&cc_load_policy=0&iv_load_policy=3`}
                  title={v.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  onLoad={(e) => {
                    const loaded = e.currentTarget
                    // Ask the player to report its time and length (for the seek bar).
                    loaded.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: v._id, channel: 'widget' }), '*')
                    // Keep sound on for the next videos once it's been turned on.
                    if (soundOn) {
                      window.setTimeout(() => {
                        ytCommand(loaded, 'unMute')
                        ytCommand(loaded, 'setVolume', [100])
                      }, 600)
                    }
                  }}
                />
              ) : (
                <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt="" loading="lazy" />
              )}
              {/* Catches swipes (so the feed scrolls) and taps (sound / pause). */}
              <button type="button" className="reel-touch" onClick={onTap} aria-label={soundOn ? 'Pause or play' : 'Turn on sound'}>
                {i === active && !soundOn && <span className="reel-chip">🔇 Tap for sound</span>}
                {i === active && soundOn && paused && <span className="reel-paused">▶</span>}
              </button>
              {i === active && !v.isShort && (
                <div className="reel-controls">
                  <Scrubber current={progress.current} duration={progress.duration} onSeek={onSeek} />
                  <button
                    type="button"
                    className="reel-rotate"
                    onClick={() => setRotated((r) => !r)}
                    aria-label={rotated ? 'Exit full screen' : 'Full screen (turn your phone sideways)'}
                    aria-pressed={rotated}
                  >
                    <FullScreenIcon exit={rotated} />
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="reel-hide"
              onClick={() => {
                setHidden((prev) => new Set(prev).add(v._id))
                void hide({ videoId: v._id })
              }}
            >
              🙅 Not funny anymore
            </button>
          </section>
        ))}
        <section className="reel reel-end-card">
          <p className="feed-emoji">💜</p>
          <p>That's all for now</p>
        </section>
      </div>
    )
  }

  return (
    <div className="feed-screen">
      {content}
      <button type="button" className="reel-back" onClick={onBack} aria-label="Back">
        ←
      </button>
      <div className="feed-corn">
        <CornButton onOpenBuddies={onOpenBuddies} />
      </div>
    </div>
  )
}

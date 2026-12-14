import { useMutation, useQuery } from 'convex/react'
import { useEffect, useMemo, useRef, useState } from 'react'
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

/** A full-screen, swipeable feed of funny videos, one per screen. */
export function FunnyFeed({ onBack, onOpenBuddies }: { onBack: () => void; onOpenBuddies: () => void }) {
  const results = useQuery(api.videos.all)
  // A new order every time the feed opens or the page is refreshed. Sorting by a hash
  // (not reshuffling) keeps the order steady while the feed is open, even as videos come and go.
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const shuffled = useMemo(
    () => (results ?? []).slice().sort((a, b) => hash(a._id, seed) - hash(b._id, seed)),
    [results, seed],
  )
  const hide = useMutation(api.videos.hide)
  const [hidden, setHidden] = useState<Set<Id<'funnyVideos'>>>(new Set())
  const [active, setActive] = useState(0)
  const [soundOn, setSoundOn] = useState(false)
  const [paused, setPaused] = useState(false)
  const feedRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const videos = shuffled.filter((v) => !hidden.has(v._id))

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
          }
        }
      },
      { root, threshold: 0.6 },
    )
    root.querySelectorAll('[data-index]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [videos.length])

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
      <div className="feed" ref={feedRef}>
        {videos.map((v, i) => (
          <section key={v._id} className="reel" data-index={i} aria-label={v.title}>
            {i === active ? (
              <iframe
                ref={frameRef}
                src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1&mute=1&playsinline=1&controls=0&rel=0&loop=1&playlist=${v.youtubeId}&enablejsapi=1`}
                title={v.title}
                allow="autoplay; encrypted-media; picture-in-picture"
                onLoad={(e) => {
                  // Keep sound on for the next videos once it's been turned on.
                  if (soundOn) {
                    const frame = e.currentTarget
                    window.setTimeout(() => {
                      ytCommand(frame, 'unMute')
                      ytCommand(frame, 'setVolume', [100])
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

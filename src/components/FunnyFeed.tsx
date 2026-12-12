import { useMutation, usePaginatedQuery } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'

const PAGE = 6

/** A vertical, swipeable feed of funny videos, one per screen. */
export function FunnyFeed({ onBack }: { onBack: () => void }) {
  const { results, status, loadMore } = usePaginatedQuery(api.videos.feed, {}, { initialNumItems: PAGE })
  const hide = useMutation(api.videos.hide)
  const [hidden, setHidden] = useState<Set<Id<'funnyVideos'>>>(new Set())
  const [active, setActive] = useState(0)
  const feedRef = useRef<HTMLDivElement>(null)
  const videos = results.filter((v) => !hidden.has(v._id))

  // Track which reel is on screen.
  useEffect(() => {
    const root = feedRef.current
    if (!root) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index))
        }
      },
      { root, threshold: 0.6 },
    )
    root.querySelectorAll('[data-index]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [videos.length])

  // Load more before reaching the end.
  useEffect(() => {
    if (status === 'CanLoadMore' && active >= videos.length - 2) loadMore(PAGE)
  }, [active, videos.length, status, loadMore])

  const scrollTo = (index: number) => {
    const el = feedRef.current?.querySelector(`[data-index="${index}"]`)
    el?.scrollIntoView({ behavior: 'smooth' })
  }

  if (status === 'LoadingFirstPage') {
    return <div className="feed feed-message">Loading funny videos…</div>
  }

  if (videos.length === 0) {
    return (
      <div className="feed feed-message">
        <p className="feed-emoji">🙈</p>
        <h2>No funny videos yet</h2>
        <p className="muted">Ask your buddy to send some from “Support someone”.</p>
        <button type="button" className="secondary" onClick={onBack}>
          Back
        </button>
      </div>
    )
  }

  return (
    <div className="feed" ref={feedRef}>
      {videos.map((v, i) => (
        <section key={v._id} className="reel" data-index={i}>
          <div className="reel-top">
            <button type="button" className="reel-back" onClick={onBack} aria-label="Back">
              ←
            </button>
            <span className="reel-title">{v.title}</span>
          </div>
          <div className="reel-video">
            {Math.abs(i - active) === 0 ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1&playsinline=1&rel=0&loop=1&playlist=${v.youtubeId}`}
                title={v.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt="" loading="lazy" />
            )}
          </div>
          <div className="reel-actions">
            <button
              type="button"
              className="reel-button"
              onClick={() => {
                setHidden((prev) => new Set(prev).add(v._id))
                void hide({ videoId: v._id })
              }}
            >
              🙅 Not funny anymore
            </button>
            {i < videos.length - 1 ? (
              <button type="button" className="reel-button reel-next" onClick={() => scrollTo(i + 1)}>
                Next ↓
              </button>
            ) : (
              <span className="reel-end">{status === 'Exhausted' ? "That's all for now 💜" : 'Loading more…'}</span>
            )}
          </div>
        </section>
      ))}
    </div>
  )
}

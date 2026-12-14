import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { URGENT_EMOTIONS, moodLabel } from '../emotions'
import type { Saved } from './CheckIn'
import { MoodChart } from './MoodChart'
import { MoodFace } from './MoodFace'

export type Path = 'self' | 'give'

/** After the check-in: pick getting support or supporting someone. */
export function Home({
  saved,
  onPick,
  onCheckIn,
}: {
  saved: Saved | null
  onPick: (path: Path) => void
  onCheckIn: () => void
}) {
  const recent = useQuery(api.moodLogs.mine, { limit: 5 })
  const unopenedPostcards = useQuery(api.postcards.unopenedCount) ?? 0
  const unopenedVideos = useQuery(api.videoMessages.unopenedCount) ?? 0
  const wrappedGifts = useQuery(api.gifts.unopenedCount) ?? 0
  const unopened = unopenedPostcards + unopenedVideos + wrappedGifts
  const needsSupport =
    saved !== null && (saved.score < 20 || saved.emotions.some((e) => URGENT_EMOTIONS.has(e)))

  return (
    <main className="screen checkin">
      {saved ? (
        <section className="card center-text">
          <MoodFace score={saved.score} size={90} />
          <h1>Checked in</h1>
          <p className="muted">
            {saved.score < 35
              ? "Thank you for being honest with yourself. That's a hard thing to do right now."
              : 'Thanks for checking in with yourself.'}
          </p>
        </section>
      ) : (
        <section className="card center-text">
          <h1>That's okay</h1>
          <p className="muted">
            You don't have to put it into words right now. You can check in later, whenever it feels right.
          </p>
        </section>
      )}

      {needsSupport && (
        <section className="card support-card">
          <h2>You don't have to get through this alone</h2>
          <p>
            Hold the corn to alert your support buddy. If you might act on thoughts of hurting yourself, call your
            local emergency number or a crisis line now.
          </p>
          <a className="secondary block" href="https://findahelpline.com" target="_blank" rel="noreferrer">
            Find a crisis line near you
          </a>
        </section>
      )}

      <h2 className="section-title">What do you need right now?</h2>
      <button type="button" className="path-card path-self" onClick={() => onPick('self')}>
        <span className="path-emoji" aria-hidden="true">🫶</span>
        <span>
          <strong>
            Get support
            {unopened > 0 && (
              <span className="badge" aria-label={`${unopened} unopened messages`}>
                {unopened}
              </span>
            )}
          </strong>
          <span className="path-sub">Things that can help lift your mood</span>
        </span>
      </button>
      <button type="button" className="path-card path-give" onClick={() => onPick('give')}>
        <span className="path-emoji" aria-hidden="true">💌</span>
        <span>
          <strong>Support someone</strong>
          <span className="path-sub">Send some care to your buddy, or to anyone who needs it</span>
        </span>
      </button>

      <MoodChart />

      <section className="card">
        <h2>Recent check-ins</h2>
        {recent === undefined ? (
          <p className="muted small">Loading…</p>
        ) : recent.length === 0 ? (
          <p className="muted small">No check-ins yet.</p>
        ) : (
          <ul className="recent">
            {recent.map((log) => (
              <li key={log._id}>
                <MoodFace score={log.score} size={36} />
                <div>
                  <div className="recent-top">
                    <strong>{moodLabel(log.score)}</strong>
                    <span className="muted small">{formatTime(log._creationTime)}</span>
                  </div>
                  {log.emotions.length > 0 && <div className="muted small">{log.emotions.join(' · ')}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="secondary" onClick={onCheckIn}>
        {saved ? 'New check-in' : 'Check in now'}
      </button>
    </main>
  )
}

function formatTime(ms: number): string {
  const d = new Date(ms)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return sameDay ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
}

import { useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import { URGENT_EMOTIONS } from '../emotions'
import type { Saved } from './CheckIn'
import { MoodChart } from './MoodChart'
import { KernelCount } from './Kernel'
import { MyMoodPortrait } from './MoodPortrait'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { tzOffset } from '../lib/tzOffset'

export type Path = 'self' | 'give'

type Goals = FunctionReturnType<typeof api.goals.today>

/** One line under "Your Corn Path": the square, today's goals, and a sun for waking up on time. */
function cornPathLine(goals: Goals | undefined, wokeOnTime: boolean) {
  const parts: string[] = []
  if (goals) {
    const done = goals.goals.filter((g) => g.done).length
    parts.push(`Day ${mapOf(goals.square).day} of ${MAP_DAYS}`)
    if (goals.steppedToday) parts.push('done for today 🌽')
    else if (goals.goals.length === 0) parts.push("set today's goals")
    else parts.push(`${Math.min(done, goals.needed)} of ${goals.needed} goals today`)
  }
  if (wokeOnTime) parts.push('up on time ☀️')
  return parts.length > 0 ? parts.join(' · ') : 'Your goals, your character and your wake-up time'
}

/** After the check-in: pick getting support or supporting someone. */
export function Home({
  saved,
  onPick,
  onCheckIn,
  onOpenBoard,
}: {
  saved: Saved | null
  onPick: (path: Path) => void
  onCheckIn: () => void
  onOpenBoard: () => void
}) {
  const unopenedPostcards = useQuery(api.postcards.unopenedCount) ?? 0
  const unopenedVideos = useQuery(api.videoMessages.unopenedCount) ?? 0
  const wrappedGifts = useQuery(api.gifts.unopenedCount) ?? 0
  const unopened = unopenedPostcards + unopenedVideos + wrappedGifts
  const goals = useQuery(api.goals.today, { tzOffset: tzOffset() })
  const morning = useQuery(api.wakeUp.myToday)
  const shop = useQuery(api.kernels.shop)
  const needsSupport =
    saved !== null && (saved.score < 20 || saved.emotions.some((e) => URGENT_EMOTIONS.has(e)))

  return (
    <main className="screen checkin">
      {saved ? (
        <section className="card center-text">
          <MyMoodPortrait score={saved.score} size={110} />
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

      <button type="button" className="path-card path-corn" onClick={onOpenBoard}>
        <span className="path-emoji" aria-hidden="true">🌽</span>
        <span>
          <strong>Your Corn Path</strong>
          <span className="path-sub">
            {cornPathLine(goals, morning?.answer === 'on_time')}
            {shop && (
              <>
                {' · '}
                <KernelCount count={shop.kernels} size={13} />
              </>
            )}
          </span>
        </span>
      </button>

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

      <button type="button" className="secondary" onClick={onCheckIn}>
        {saved ? 'New check-in' : 'Check in now'}
      </button>
    </main>
  )
}

import { useQuery } from 'convex/react'
import { HandHeart, Heart } from 'lucide-react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import { needsSupport } from '../emotions'
import type { Saved } from './CheckIn'
import { MoodChart } from './MoodChart'
import { RoutineCard } from './RoutineCard'
import { RoutineCob } from './RoutineCob'
import { Row } from './Row'
import { SkyHero } from './SkyHero'
import { KernelCount } from './Kernel'
import { MyMoodPortrait } from './MoodPortrait'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import type { RoutineKind } from '../../convex/routineSteps'
import { useToday } from '../lib/useToday'

export type Path = 'self' | 'give'

type Goals = FunctionReturnType<typeof api.goals.today>

/** One line under "Your Corn Path": the square, today's goals, and a sun for waking up on time. */
function cornPathLine(goals: Goals | undefined, wokeOnTime: boolean) {
  const parts: string[] = []
  if (goals) {
    const done = goals.goals.filter((g) => g.done).length
    parts.push(`Day ${mapOf(goals.square).day} of ${MAP_DAYS}`)
    if (goals.goals.length === 0) parts.push("set today's goals")
    else if (done === goals.goals.length) parts.push('all goals done 🌽')
    else parts.push(`${done} of ${goals.goals.length} goals today`)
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
  onRoutine,
  onRoutineSettings,
}: {
  saved: Saved | null
  onPick: (path: Path) => void
  onCheckIn: () => void
  onOpenBoard: () => void
  onRoutine: (kind: RoutineKind) => void
  onRoutineSettings: (kind: RoutineKind) => void
}) {
  const me = useQuery(api.users.me)
  const openNow = useQuery(api.support.openNow) ?? 0
  const goals = useQuery(api.goals.today, useToday())
  const morning = useQuery(api.wakeUp.myToday)
  const shop = useQuery(api.kernels.shop)

  const done = goals?.goals.filter((g) => g.done).length ?? 0

  return (
    <main className="screen checkin">
      <SkyHero
        portrait={<MyMoodPortrait score={saved?.score ?? 55} size={104} />}
      >
        {(greeting) => (
          <>
            <h1>
              {greeting}
              {me?.username ? `, ${me.username}` : ''}
            </h1>
            <p>
              {!saved
                ? "You don't have to put it into words right now. Check in whenever it feels right."
                : saved.score < 35
                  ? "Thank you for being honest with yourself. That's a hard thing to do right now."
                  : 'Thanks for checking in with yourself.'}
            </p>
            <button type="button" className="sky-button" onClick={onCheckIn}>
              {saved ? 'New check-in' : 'Check in now'}
            </button>
          </>
        )}
      </SkyHero>

      {needsSupport(saved) && (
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
      <div className="care-cards">
        <button type="button" className="care-card care-self" onClick={() => onPick('self')}>
          <Heart size={28} aria-hidden="true" />
          {openNow > 0 && (
            <span className="badge tile-badge" aria-label={`${openNow} to open`}>
              {openNow}
            </span>
          )}
          <strong>Get support</strong>
          <span>Things that can help lift your mood</span>
        </button>
        <button type="button" className="care-card care-give" onClick={() => onPick('give')}>
          <HandHeart size={28} aria-hidden="true" />
          <strong>Support someone</strong>
          <span>Send some care to your buddy, or to anyone who needs it</span>
        </button>
      </div>

      <h2 className="section-title">Today</h2>
      <section className="card rows">
        <Row
          icon={<RoutineCob done={done} total={goals?.goals.length ?? 0} size={50} />}
          title="Your Corn Path"
          sub={
            <>
              {cornPathLine(goals, morning?.answer === 'on_time')}
              {shop && (
                <>
                  {' · '}
                  <KernelCount count={shop.kernels} size={13} />
                </>
              )}
            </>
          }
          onClick={onOpenBoard}
        />
        <RoutineCard onOpen={onRoutine} onSettings={onRoutineSettings} />
      </section>

      <MoodChart />
    </main>
  )
}

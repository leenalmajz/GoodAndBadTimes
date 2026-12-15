import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { tzOffset } from '../lib/tzOffset'
import { CornMap } from './CornMap'
import { Kernel, KernelCount } from './Kernel'
import { TodayGoals } from './TodayGoals'
import { WakeUpCard } from './WakeUpCard'
import { WeeklyGoals } from './WeeklyGoals'

const DAY_MS = 24 * 60 * 60 * 1000

/** The day's three kernels: one each for doing the goals, waking up on time and checking in. */
const DAILY = [
  { key: 'goals', label: 'Goals' },
  { key: 'wake', label: 'Up on time' },
  { key: 'checkin', label: 'Check-in' },
] as const

/** Weekday letter for a local day number. */
function weekday(day: number) {
  return new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' })
}

/** The Corn Path: this map with your character on it, the last two weeks, today's goals and wake-up time. */
export function Board({ onBack, onShop }: { onBack: () => void; onShop: () => void }) {
  const state = useQuery(api.board.state, { tzOffset: tzOffset() })
  const map = state ? mapOf(state.square) : null
  const today = state?.recentDays[state.recentDays.length - 1]

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section className="board-head">
        <h1>The Corn Path</h1>
        {state && (
          <button type="button" className="shop-button" onClick={onShop}>
            <KernelCount count={state.kernels} />
            <span>Shop ›</span>
          </button>
        )}
      </section>
      <section>
        <p className="muted board-intro">
          Do what you set out to do today and your character moves one square. On a hard day, one thing is enough.
          Each map is {MAP_DAYS} days.
        </p>
      </section>

      {state === undefined || state === null || map === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <section className="card board-card">
            <div className="map-title">
              <h2>{map.name}</h2>
              <span className="muted small">
                Map {map.index + 1} · day {map.day} of {MAP_DAYS}
              </span>
            </div>
            <CornMap
              square={state.square}
              character={state.character}
              accessory={state.accessory}
              resting={!state.steppedToday}
            />
            {today && (
              <div className="today-kernels">
                <span className="muted small">Today</span>
                {DAILY.map(({ key, label }) => (
                  <span key={key} className={today[key] ? 'earned' : undefined}>
                    <Kernel size={18} empty={!today[key]} />
                    {label}
                  </span>
                ))}
              </div>
            )}
            <ol className="day-row" aria-label="Kernels each day, the last two weeks">
              {state.recentDays.map((d) => {
                const score = DAILY.filter(({ key }) => d[key]).length
                return (
                  <li key={d.day} className={d.today ? 'today' : undefined}>
                    <span className="day-kernels" aria-hidden="true">
                      {DAILY.map(({ key }) => (
                        <Kernel key={key} size={9} empty={!d[key]} />
                      ))}
                    </span>
                    <span className="day-letter">{weekday(d.day)}</span>
                    <span className="sr-only">
                      {d.today ? 'today, ' : ''}
                      {score} of 3 kernels
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>

          <TodayGoals />

          <WeeklyGoals />

          <WakeUpCard />
        </>
      )}
    </main>
  )
}

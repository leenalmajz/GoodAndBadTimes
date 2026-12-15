import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { tzOffset } from '../lib/tzOffset'
import { CornMap } from './CornMap'
import { TodayGoals } from './TodayGoals'
import { WakeUpCard } from './WakeUpCard'

const DAY_MS = 24 * 60 * 60 * 1000

/** Weekday letter for a local day number. */
function weekday(day: number) {
  return new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' })
}

/** The Corn Path: this map with your character on it, the last two weeks, today's goals and wake-up time. */
export function Board({ onBack }: { onBack: () => void }) {
  const state = useQuery(api.board.state, { tzOffset: tzOffset() })
  const map = state ? mapOf(state.square) : null

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>The Corn Path</h1>
        <p className="muted">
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
            <ol className="day-row" aria-label="The last two weeks">
              {state.recentDays.map((d) => (
                <li key={d.day} className={d.today && !d.stepped ? 'waiting' : undefined}>
                  <span aria-hidden="true">{d.stepped ? '🌽' : d.today ? '' : '💤'}</span>
                  <span className="day-letter">{weekday(d.day)}</span>
                  <span className="day-sun" aria-hidden="true">
                    {d.wokeOnTime ? '☀️' : ''}
                  </span>
                  <span className="sr-only">
                    {d.stepped ? 'moved forward' : d.today ? 'today' : 'rested'}
                    {d.wokeOnTime ? ', woke up on time' : ''}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <TodayGoals />

          <WakeUpCard />
        </>
      )}
    </main>
  )
}

import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { tzOffset } from '../lib/tzOffset'
import { CornMap } from './CornMap'
import { Kernel, KernelCount } from './Kernel'
import { TodayGoals } from './TodayGoals'
import { WakeUpCard } from './WakeUpCard'
import { type SupportScreen, WeeklyGoals } from './WeeklyGoals'

const DAY_MS = 24 * 60 * 60 * 1000

type DayKernels = { goals: number; wake: boolean }

/** The day's three kernels: half the goals done, three quarters of them, and waking up on time. */
const DAILY = [
  { label: 'Half your goals', earned: (d: DayKernels) => d.goals >= 1 },
  { label: '¾ of your goals', earned: (d: DayKernels) => d.goals >= 2 },
  { label: 'Up on time', earned: (d: DayKernels) => d.wake },
]

/** Weekday letter for a local day number. */
function weekday(day: number) {
  return new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' })
}

/** The Corn Path: this map with your character on it, the last two weeks, today's goals and wake-up time. */
export function Board({
  onBack,
  onShop,
  onSupport,
}: {
  onBack: () => void
  onShop: () => void
  onSupport: (screen: SupportScreen) => void
}) {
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
            <span>Store ›</span>
          </button>
        )}
      </section>
      {state === undefined || state === null || map === null ? (
        <p className="muted">Loading…</p>
      ) : state.needsSetup ? (
        <BoardSetup onSupport={onSupport} />
      ) : (
        <>
          <section>
            <p className="muted board-intro">
              Do what you set out to do today and your character moves one square. On a hard day, one thing is
              enough. Each map is {MAP_DAYS} days.
            </p>
          </section>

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
                {DAILY.map(({ label, earned }) => (
                  <span key={label} className={earned(today) ? 'earned' : undefined}>
                    <Kernel size={18} empty={!earned(today)} />
                    {label}
                  </span>
                ))}
              </div>
            )}
            <ol className="day-row" aria-label="Kernels each day, the last two weeks">
              {state.recentDays.map((d) => {
                const score = DAILY.filter(({ earned }) => earned(d)).length
                return (
                  <li key={d.day} className={d.today ? 'today' : undefined}>
                    <span className="day-kernels" aria-hidden="true">
                      {DAILY.map(({ label, earned }) => (
                        <Kernel key={label} size={9} empty={!earned(d)} />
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

          <WeeklyGoals onSupport={onSupport} />

          <WakeUpCard />
        </>
      )}
    </main>
  )
}

/** First time on the Corn Path: write this week's goals (with how many times), then today's. */
function BoardSetup({ onSupport }: { onSupport: (screen: SupportScreen) => void }) {
  const start = useMutation(api.board.start)
  const [step, setStep] = useState<'week' | 'today'>('week')
  const [busy, setBusy] = useState(false)

  const begin = () => {
    setBusy(true)
    start()
      .catch(() => {})
      .finally(() => setBusy(false))
  }

  return (
    <>
      <section className="board-setup-intro">
        <p className="muted small">Step {step === 'week' ? 1 : 2} of 2</p>
        {step === 'week' ? (
          <>
            <h2>What do you want to do this week?</h2>
            <p className="muted">
              Say how many times, like <em>do sport, 2 times a week</em>. Each day you can pick them into your goals.
            </p>
          </>
        ) : (
          <>
            <h2>And today?</h2>
            <p className="muted">
              What would make today a good day? Pick from this week's goals or write your own. Do half of them for a
              kernel, three quarters for two.
            </p>
          </>
        )}
      </section>

      {step === 'week' ? <WeeklyGoals onSupport={onSupport} /> : <TodayGoals />}

      <div className="board-setup-actions">
        {step === 'week' ? (
          <button type="button" className="primary" onClick={() => setStep('today')}>
            Next: today's goals ›
          </button>
        ) : (
          <>
            <button type="button" className="secondary" onClick={() => setStep('week')}>
              ‹ Back
            </button>
            <button type="button" className="primary" disabled={busy} onClick={begin}>
              Start my path 🌽
            </button>
          </>
        )}
      </div>
    </>
  )
}

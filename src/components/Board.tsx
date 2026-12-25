import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { dailyOf } from '../lib/dayKernels'
import { tzOffset } from '../lib/tzOffset'
import { useToday } from '../lib/useToday'
import { CornMap } from './CornMap'
import { Kernel, KernelCount } from './Kernel'
import { TodayGoals } from './TodayGoals'
import { WakeUpCard } from './WakeUpCard'
import { type SupportScreen, WeeklyGoals } from './WeeklyGoals'

/** The Corn Path: this map with your character on it, today's and this week's goals, and wake-up time. */
export function Board({
  onBack,
  onShop,
  onSupport,
  onStudy,
  onStartMorning,
}: {
  onBack: () => void
  onShop: () => void
  onSupport: (screen: SupportScreen) => void
  onStudy: () => void
  onStartMorning: () => void
}) {
  const offset = tzOffset()
  const state = useQuery(api.board.state, useToday())
  const visit = useMutation(api.board.visit)
  const map = state ? mapOf(state.square) : null
  const today = state?.today

  // Opening the Corn Path is what moves the character: one square, once a day.
  const ready = state !== undefined && state !== null && !state.needsSetup
  const steppedToday = state?.steppedToday ?? true
  useEffect(() => {
    if (ready && !steppedToday) void visit({ tzOffset: offset }).catch(() => {})
  }, [ready, steppedToday, visit, offset])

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
              Come by each day and your character moves one square. Tap a square to see that day's kernels. Each
              map is {MAP_DAYS} days.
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
              steps={state.steps}
            />
            {today && (
              <div className="today-kernels">
                <span className="muted small">Today</span>
                {dailyOf(today).map(({ label, earned }) => (
                  <span key={label} className={earned ? 'earned' : undefined}>
                    <Kernel size={18} empty={!earned} />
                    {label}
                  </span>
                ))}
              </div>
            )}
          </section>

          <button type="button" className="study-button" onClick={onStudy}>
            <span aria-hidden="true" style={{ fontSize: '1.8rem' }}>
              🍅
            </span>
            <span>
              <strong>Pomodoro</strong>
              <span className="small">Focus in the library or the café, with your character beside you</span>
            </span>
            <span className="arrow" aria-hidden="true">
              ›
            </span>
          </button>

          <TodayGoals />

          <WeeklyGoals onSupport={onSupport} />

          <WakeUpCard onStartMorning={onStartMorning} />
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

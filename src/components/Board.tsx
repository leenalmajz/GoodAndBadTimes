import { useMutation, useQuery } from 'convex/react'
import { Map as MapIcon, Minimize2, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { dailyOf } from '../lib/dayKernels'
import { tzOffset } from '../lib/tzOffset'
import { useNow } from '../lib/useNow'
import { useToday } from '../lib/useToday'
import { CornMap } from './CornMap'
import { Kernel, KernelCount } from './Kernel'
import { LastWeek } from './LastWeek'
import { Row } from './Row'
import { TodayGoals } from './TodayGoals'
import { WakeUpCard } from './WakeUpCard'
import { type SupportScreen, WeeklyGoals } from './WeeklyGoals'

/** Goals: where your character is on the map, today's kernels, today's and this week's goals, and wake-up time. */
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
  const table = useQuery(api.study.mine)
  const visit = useMutation(api.board.visit)
  const map = state ? mapOf(state.square) : null
  const now = useNow()
  const [whole, setWhole] = useState(false)

  // Opening this page is what moves the character: one square, once a day.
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
        <div>
          <p className="board-date">
            {new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1>Goals</h1>
        </div>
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
          <section className="card board-card">
            <CornMap
              square={state.square}
              character={state.character}
              accessory={state.accessory}
              steps={state.steps}
              whole={whole}
            />
            <div className="board-place">
              <div>
                <h2>{map.name}</h2>
                <span className="muted small">
                  Day {map.day} of {MAP_DAYS}
                </span>
              </div>
              <button type="button" className="board-zoom" aria-expanded={whole} onClick={() => setWhole(!whole)}>
                {whole ? <Minimize2 size={16} aria-hidden="true" /> : <MapIcon size={16} aria-hidden="true" />}
                {whole ? 'Smaller' : 'Whole map'}
              </button>
            </div>
            <ul className="day-kernels" aria-label="Today's kernels">
              {dailyOf(state.today).map(({ label, earned }) => (
                <li key={label} className={earned ? 'earned' : undefined}>
                  <Kernel size={26} empty={!earned} />
                  <span>
                    {label}
                    <span className="sr-only">{earned ? ': earned' : ': not yet'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <TodayGoals />

          <WeeklyGoals onSupport={onSupport} />

          <section className="card rows">
            <LastWeek />
            <WakeUpCard onStartMorning={onStartMorning} />
            <Row
              icon={<Timer size={24} />}
              tint="rose"
              title="Pomodoro"
              sub={table?.together ? `You're sitting with ${table.buddy.username}` : 'Focus on your own or with a buddy'}
              onClick={onStudy}
            />
          </section>
        </>
      )}
    </main>
  )
}

/** First time here: write this week's goals (with how many times), then today's. */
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
              What would make today a good day? Pick from this week's goals or write your own.
            </p>
          </>
        )}
      </section>

      {step === 'week' ? <WeeklyGoals setup onSupport={onSupport} /> : <TodayGoals />}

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
              Start
            </button>
          </>
        )}
      </div>
    </>
  )
}

import { useMutation, useQuery } from 'convex/react'
import { type FormEvent, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { RoutineKind } from '../../convex/routineSteps'
import { errorText } from '../lib/errorText'
import { tzOffset } from '../lib/tzOffset'
import { TodayGoals } from './TodayGoals'

const MAX_LENGTH = 80

/** The goals step: today's in the morning, tomorrow's in the evening. `day`: the local day the routine counts for. */
export function RoutineGoals({ kind, day, onBack }: { kind: RoutineKind; day: number; onBack: () => void }) {
  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back to your routine
      </button>
      {kind === 'morning' ? <TodayGoals /> : <TomorrowGoals day={day + 1} />}
      <button type="button" className="primary" onClick={onBack}>
        Back to your routine
      </button>
    </main>
  )
}

function TomorrowGoals({ day }: { day: number }) {
  const offset = tzOffset()
  const list = useQuery(api.goals.onDay, { day })
  const add = useMutation(api.goals.add)
  const remove = useMutation(api.goals.remove)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<unknown>) => {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    void run(async () => {
      await add({ text, tzOffset: offset, day })
      setText('')
    })
  }

  return (
    <section className="card goals-card">
      <h2>A goal for tomorrow</h2>
      <p className="muted small">One small thing is enough.</p>
      {list && list.goals.length > 0 && (
        <ul className="goal-list">
          {list.goals.map((g) => (
            <li key={g._id}>
              <span className="goal-tick">🌽 {g.text}</span>
              <button
                type="button"
                className="goal-remove"
                aria-label={`Remove “${g.text}”`}
                onClick={() => void run(() => remove({ goalId: g._id, tzOffset: offset }))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="goal-add" onSubmit={submit}>
        <input
          type="text"
          value={text}
          maxLength={MAX_LENGTH}
          onChange={(e) => setText(e.target.value)}
          placeholder="What would make tomorrow a good day?"
          aria-label="New goal for tomorrow"
        />
        <button type="submit" className="goal-add-button" disabled={busy || !text.trim()}>
          Add
        </button>
      </form>
      {list && list.saved.length > 0 && (
        <div className="saved-goals">
          <p className="muted small">Your goals</p>
          <ul className="chips goal-ideas">
            {list.saved.map((t) => (
              <li key={t}>
                <button
                  type="button"
                  className="chip"
                  disabled={busy}
                  onClick={() => void run(() => add({ text: t, tzOffset: offset, day }))}
                >
                  + {t}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="error small">{error}</p>}
    </section>
  )
}

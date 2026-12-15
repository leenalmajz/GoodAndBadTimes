import { useMutation, useQuery } from 'convex/react'
import { type FormEvent, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { BONUS_KERNELS, nextBonusSquare } from '../../convex/boardSquares'
import { MAP_DAYS, mapOf } from '../lib/cornMaps'
import { tzOffset } from '../lib/tzOffset'

const MAX_GOALS = 5
const MAX_LENGTH = 80

function errorText(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  // Convex wraps thrown errors: keep the sentence the server wrote.
  return message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? 'Something went wrong. Try again.'
}

/** Today's 1–5 goals, some picked from this week's. Ticking enough of them (all, or one on a hard day) moves the character on the Corn Path. */
export function TodayGoals() {
  const offset = tzOffset()
  const today = useQuery(api.goals.today, { tzOffset: offset })
  const add = useMutation(api.goals.add)
  const toggle = useMutation(api.goals.toggle)
  const remove = useMutation(api.goals.remove)
  const copyYesterday = useMutation(api.goals.copyYesterday)
  const forgetSaved = useMutation(api.goals.forgetSaved)
  const addFromWeek = useMutation(api.goals.addFromWeek)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (today === undefined || today === null) return null
  const { goals, hardDay, needed, steppedToday, square, yesterday, saved, fromWeek } = today
  const done = goals.filter((g) => g.done).length
  const bonusIn = nextBonusSquare(square) - square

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
      await add({ text, tzOffset: offset })
      setText('')
    })
  }

  return (
    <section className="card goals-card">
      <h2>Today's goals</h2>

      {hardDay && !steppedToday && goals.length > 1 && (
        <p className="goals-gentle">Today's a hard day. One thing is enough 💜</p>
      )}

      {goals.length > 0 && (
        <ul className="goal-list">
          {goals.map((g) => (
            <li key={g._id}>
              <button
                type="button"
                className="goal-tick"
                aria-pressed={g.done}
                onClick={() => void run(() => toggle({ goalId: g._id, tzOffset: offset }))}
              >
                <span className="goal-box" aria-hidden="true">
                  {g.done ? '✓' : ''}
                </span>
                <span className="goal-text">
                  {g.text}
                  {g.weekly && (
                    <span className="goal-weekly-tag">
                      This week: {Math.min(g.weekly.count, g.weekly.target)} of {g.weekly.target}
                    </span>
                  )}
                </span>
              </button>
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

      {goals.length < MAX_GOALS && fromWeek.length > 0 && (
        <div className="saved-goals from-week">
          <p className="muted small">From this week</p>
          <ul className="chips goal-ideas">
            {fromWeek.map((w) => (
              <li key={w._id}>
                <button
                  type="button"
                  className="chip"
                  disabled={busy}
                  onClick={() => void run(() => addFromWeek({ weeklyGoalId: w._id, tzOffset: offset }))}
                >
                  + {w.text} ({w.count}/{w.target})
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {goals.length < MAX_GOALS && !steppedToday && (
        <form className="goal-add" onSubmit={submit}>
          <input
            type="text"
            value={text}
            maxLength={MAX_LENGTH}
            onChange={(e) => setText(e.target.value)}
            placeholder={goals.length === 0 ? 'What would make today a good day?' : 'Add another (optional)'}
            aria-label="New goal"
          />
          <button type="submit" className="goal-add-button" disabled={busy || !text.trim()}>
            Add
          </button>
        </form>
      )}

      {goals.length === 0 && yesterday.length > 0 && (
        <button
          type="button"
          className="secondary goal-yesterday"
          disabled={busy}
          onClick={() => void run(() => copyYesterday({ tzOffset: offset }))}
        >
          Same as yesterday
          <span className="muted small">{yesterday.join(' · ')}</span>
        </button>
      )}

      {goals.length < MAX_GOALS && !steppedToday && saved.length > 0 && (
        <div className="saved-goals">
          <p className="muted small">Your goals</p>
          <ul className="chips goal-ideas">
            {saved.map((t) => (
              <li key={t} className="saved-goal">
                <button
                  type="button"
                  className="chip"
                  disabled={busy}
                  onClick={() => void run(() => add({ text: t, tzOffset: offset }))}
                >
                  + {t}
                </button>
                <button
                  type="button"
                  className="saved-goal-forget"
                  aria-label={`Stop suggesting “${t}”`}
                  onClick={() => void run(() => forgetSaved({ text: t }))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="error small">{error}</p>}

      {steppedToday ? (
        <p className="goals-status">
          Done for today 🌽 Day {mapOf(square).day} of {MAP_DAYS} on {mapOf(square).name.toLowerCase()}.
        </p>
      ) : (
        goals.length > 0 && (
          <p className="goals-status muted small">
            {Math.min(done, needed)} of {needed}
            {` · ${BONUS_KERNELS} kernels in ${bonusIn} ${bonusIn === 1 ? 'day' : 'days'} 🎁`}
          </p>
        )
      )}
    </section>
  )
}

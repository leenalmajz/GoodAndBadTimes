import { useMutation, useQuery } from 'convex/react'
import { type FormEvent, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { nextGift } from '../../convex/boardSquares'
import { tzOffset } from '../lib/tzOffset'

const MAX_GOALS = 3
const MAX_LENGTH = 80
/** Ideas for days when nothing comes to mind. */
const SUGGESTIONS = ['Drink a glass of water', 'Get some fresh air', 'Tidy one small thing', 'Message someone I like']

function errorText(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  // Convex wraps thrown errors: keep the sentence the server wrote.
  return message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? 'Something went wrong. Try again.'
}

/**
 * Today's 1–3 goals. Ticking enough of them (all, or one on a hard day) moves the character on the Corn Path.
 * With `onOpenBoard` (on Home) the header opens the board.
 */
export function TodayGoals({ onOpenBoard }: { onOpenBoard?: () => void }) {
  const offset = tzOffset()
  const today = useQuery(api.goals.today, { tzOffset: offset })
  const add = useMutation(api.goals.add)
  const toggle = useMutation(api.goals.toggle)
  const remove = useMutation(api.goals.remove)
  const copyYesterday = useMutation(api.goals.copyYesterday)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (today === undefined || today === null) return null
  const { goals, hardDay, needed, steppedToday, square, yesterday } = today
  const done = goals.filter((g) => g.done).length
  const gift = nextGift(square)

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
      {onOpenBoard ? (
        <button type="button" className="goals-head" onClick={onOpenBoard}>
          <h2>🌽 Today</h2>
          <span className="muted small">Square {square} ›</span>
        </button>
      ) : (
        <h2>Today's goals</h2>
      )}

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
                <span className="goal-text">{g.text}</span>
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

      {goals.length === 0 && (
        <>
          {yesterday.length > 0 && (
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
          <div className="chips goal-ideas">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                className="chip"
                disabled={busy}
                onClick={() => void run(() => add({ text: s, tzOffset: offset }))}
              >
                {s}
              </button>
            ))}
          </div>
        </>
      )}

      {error && <p className="error small">{error}</p>}

      {steppedToday ? (
        <p className="goals-status">Done for today 🌽 You're on square {square}.</p>
      ) : (
        goals.length > 0 && (
          <p className="goals-status muted small">
            {Math.min(done, needed)} of {needed}
            {gift && ` · next gift in ${gift.square - square} 🎁`}
          </p>
        )
      )}
    </section>
  )
}

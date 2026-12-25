import { useMutation, useQuery } from 'convex/react'
import { Check, Plus, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { errorText } from '../lib/errorText'
import { tzOffset } from '../lib/tzOffset'
import { useToday } from '../lib/useToday'

const MAX_LENGTH = 80

/** Today's goals, some picked from this week's. Adding and removing stay folded away until asked for. */
export function TodayGoals() {
  const offset = tzOffset()
  const today = useQuery(api.goals.today, useToday())
  const add = useMutation(api.goals.add)
  const toggle = useMutation(api.goals.toggle)
  const remove = useMutation(api.goals.remove)
  const copyYesterday = useMutation(api.goals.copyYesterday)
  const forgetSaved = useMutation(api.goals.forgetSaved)
  const addFromWeek = useMutation(api.goals.addFromWeek)
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (today === undefined || today === null) return null
  const { goals, yesterday, saved, fromWeek } = today
  const done = goals.filter((g) => g.done).length
  const allDone = goals.length > 0 && done === goals.length
  const edit = editing && goals.length > 0
  // Nothing on the list yet: the ways to add are the list.
  const panelOpen = adding || goals.length === 0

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
      <div className="goals-head">
        <h2>Today's goals</h2>
        {goals.length > 0 && (
          <>
            <span className="goals-count">
              {done} of {goals.length} done
            </span>
            <button type="button" className="link-button goals-edit" onClick={() => setEditing(!edit)}>
              {edit ? 'Done' : 'Edit'}
            </button>
          </>
        )}
      </div>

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
                  {g.done && <Check size={17} strokeWidth={3} />}
                </span>
                <span className="goal-text">{g.text}</span>
                {g.weekly && (
                  <span className="goal-week-tag">
                    {Math.min(g.weekly.count, g.weekly.target)} of {g.weekly.target} this week
                  </span>
                )}
              </button>
              {edit && (
                <button
                  type="button"
                  className="goal-remove"
                  aria-label={`Remove “${g.text}”`}
                  onClick={() => void run(() => remove({ goalId: g._id, tzOffset: offset }))}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {allDone && <p className="goals-done">All done for today 🌽</p>}

      {panelOpen ? (
        <div className="goal-panel">
          <form className="goal-add" onSubmit={submit}>
            <input
              type="text"
              value={text}
              maxLength={MAX_LENGTH}
              autoFocus={adding}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a goal"
              aria-label="New goal"
            />
            <button type="submit" className="goal-add-button" disabled={busy || !text.trim()}>
              Add
            </button>
          </form>

          {fromWeek.length > 0 && (
            <div className="saved-goals">
              <p className="muted small">From this week</p>
              <ul>
                {fromWeek.map((w) => (
                  <li key={w._id}>
                    <button
                      type="button"
                      className="chip"
                      disabled={busy}
                      onClick={() => void run(() => addFromWeek({ weeklyGoalId: w._id, tzOffset: offset }))}
                    >
                      + {w.text}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {saved.length > 0 && (
            <div className="saved-goals">
              <p className="muted small">Used before</p>
              <ul>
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

          {goals.length === 0 && yesterday.length > 0 && (
            <button
              type="button"
              className="link-button"
              disabled={busy}
              onClick={() => void run(() => copyYesterday({ tzOffset: offset }))}
            >
              Same as yesterday ({yesterday.length})
            </button>
          )}

          {goals.length > 0 && (
            <div className="goal-panel-actions">
              <button type="button" className="link-button" onClick={() => setAdding(false)}>
                Close
              </button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" className="goal-new" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden="true" /> Add a goal
        </button>
      )}

      {error && <p className="error small">{error}</p>}
    </section>
  )
}

import { useMutation, useQuery } from 'convex/react'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { errorText } from '../lib/errorText'
import { tzOffset } from '../lib/tzOffset'
import { useNow } from '../lib/useNow'
import { useToday } from '../lib/useToday'

/** Until noon, under today's goals: yesterday's can still be ticked. One quiet line until it's tapped. */
export function ForgottenGoals() {
  const goals = useQuery(api.goals.forgotten, useToday())
  const toggle = useMutation(api.goals.toggle)
  const morning = new Date(useNow()).getHours() < 12
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  if (!morning || !goals || goals.length === 0) return null

  if (!open) {
    return (
      <button type="button" className="link-button forgotten" onClick={() => setOpen(true)}>
        Forgot to tick something yesterday?
      </button>
    )
  }
  return (
    <div className="goal-panel">
      <p className="muted small forgotten-title">Yesterday, open until noon</p>
      <ul className="goal-list">
        {goals.map((g) => (
          <li key={g._id}>
            <button
              type="button"
              className="goal-tick"
              aria-pressed={g.done}
              onClick={() => {
                setError('')
                toggle({ goalId: g._id, tzOffset: tzOffset() }).catch((e: unknown) => setError(errorText(e)))
              }}
            >
              <span className="goal-box" aria-hidden="true">
                {g.done && <Check size={17} strokeWidth={3} />}
              </span>
              <span className="goal-text">{g.text}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="error small">{error}</p>}
      <div className="goal-panel-actions">
        <button type="button" className="link-button" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
    </div>
  )
}

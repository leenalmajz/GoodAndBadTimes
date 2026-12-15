import { useMutation, useQuery } from 'convex/react'
import { type FormEvent, useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { WEEKLY_GOAL_KERNELS } from '../../convex/boardSquares'
import { tzOffset } from '../lib/tzOffset'
import { Kernel } from './Kernel'

const MAX_OWN = 3
const VIA = { gift: 'a gift', voice: 'a voice message', postcard: 'a postcard' } as const

/** This week's goals (Monday to Sunday): "Support a buddy", which ticks itself, and up to three of my own. */
export function WeeklyGoals() {
  const offset = tzOffset()
  const week = useQuery(api.weeklyGoals.week, { tzOffset: offset })
  const add = useMutation(api.weeklyGoals.add)
  const toggle = useMutation(api.weeklyGoals.toggle)
  const remove = useMutation(api.weeklyGoals.remove)
  const claimSupport = useMutation(api.weeklyGoals.claimSupport)
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  // Supported a buddy this week: collect its kernels (the server checks and gives them once).
  const supported = week?.support.via ?? null
  const claimed = week?.support.claimed ?? true
  useEffect(() => {
    if (supported && !claimed) void claimSupport({ tzOffset: offset }).catch(() => {})
  }, [supported, claimed, claimSupport, offset])

  if (!week) return null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    setError('')
    add({ text, tzOffset: offset })
      .then(() => setText(''))
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : ''
        setError(message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? 'Something went wrong. Try again.')
      })
  }

  return (
    <section className="card goals-card">
      <div className="weekly-head">
        <h2>This week</h2>
        <span className="muted small">
          <Kernel size={12} /> {WEEKLY_GOAL_KERNELS} each
        </span>
      </div>

      <ul className="goal-list">
        <li>
          <div className="goal-tick goal-auto" data-done={supported !== null}>
            <span className="goal-box" aria-hidden="true">
              {supported ? '✓' : ''}
            </span>
            <span className="goal-text">
              💌 Support a buddy
              <span className="muted small goal-sub">
                {supported ? `You sent ${VIA[supported]} 💜` : 'Send a gift, a voice message or a postcard'}
              </span>
            </span>
          </div>
        </li>
        {week.goals.map((g) => (
          <li key={g._id}>
            <button type="button" className="goal-tick" aria-pressed={g.done} onClick={() => void toggle({ goalId: g._id })}>
              <span className="goal-box" aria-hidden="true">
                {g.done ? '✓' : ''}
              </span>
              <span className="goal-text">{g.text}</span>
            </button>
            <button
              type="button"
              className="goal-remove"
              aria-label={`Remove “${g.text}”`}
              onClick={() => void remove({ goalId: g._id })}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      {week.goals.length < MAX_OWN && (
        <form className="goal-add" onSubmit={submit}>
          <input
            type="text"
            value={text}
            maxLength={80}
            onChange={(e) => setText(e.target.value)}
            placeholder="A goal for this week"
            aria-label="New weekly goal"
          />
          <button type="submit" className="goal-add-button" disabled={!text.trim()}>
            Add
          </button>
        </form>
      )}
      {error && <p className="error small">{error}</p>}
    </section>
  )
}

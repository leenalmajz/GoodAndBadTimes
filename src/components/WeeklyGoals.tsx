import { useMutation, useQuery } from 'convex/react'
import { type FormEvent, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { WEEKLY_GOAL_KERNELS } from '../../convex/boardSquares'
import { tzOffset } from '../lib/tzOffset'
import { useToday } from '../lib/useToday'
import { Kernel } from './Kernel'

const MAX_OWN = 3
const MAX_TIMES = 7
const VIA = { gift: 'a gift', voice: 'a voice message', postcard: 'a postcard' } as const

/** The screens that count as supporting a buddy. */
export type SupportScreen = 'send-gift' | 'voice-message' | 'write-postcard'
const SUPPORT: { screen: SupportScreen; label: string }[] = [
  { screen: 'send-gift', label: '🎁 Gift' },
  { screen: 'voice-message', label: '🎙️ Voice' },
  { screen: 'write-postcard', label: '💌 Postcard' },
]

/**
 * This week's goals (Monday to Sunday): "Support a buddy", which ticks itself when a gift, voice
 * message or postcard is sent, and up to three of my own, each so many times a week. They're done
 * by picking them into today's goals and ticking them there.
 */
export function WeeklyGoals({ onSupport }: { onSupport: (screen: SupportScreen) => void }) {
  const offset = tzOffset()
  const week = useQuery(api.weeklyGoals.week, useToday())
  const add = useMutation(api.weeklyGoals.add)
  const remove = useMutation(api.weeklyGoals.remove)
  const [text, setText] = useState('')
  const [times, setTimes] = useState(1)
  const [error, setError] = useState('')

  if (!week) return null
  const supported = week.support.via

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    setError('')
    add({ text, times, tzOffset: offset })
      .then(() => {
        setText('')
        setTimes(1)
      })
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
        <li className="weekly-support">
          <div className="goal-tick goal-auto" data-done={supported !== null}>
            <span className="goal-box" aria-hidden="true">
              {supported ? '✓' : ''}
            </span>
            <span className="goal-text">
              Support a buddy
              <span className="muted small goal-sub">
                {supported ? `You sent ${VIA[supported]} 💜` : 'Send a gift, a voice message or a postcard'}
              </span>
            </span>
          </div>
          {!supported && (
            <div className="support-actions">
              {SUPPORT.map(({ screen, label }) => (
                <button key={screen} type="button" className="chip" onClick={() => onSupport(screen)}>
                  {label}
                </button>
              ))}
            </div>
          )}
        </li>
        {week.goals.map((g) => (
          <li key={g._id}>
            <div className="goal-tick goal-auto" data-done={g.done}>
              <span className="goal-box" aria-hidden="true">
                {g.done ? '✓' : ''}
              </span>
              <span className="goal-text">
                {g.text}
                <span className="goal-sub weekly-count">
                  <span className="weekly-dots" aria-hidden="true">
                    {Array.from({ length: g.target }, (_, i) => (
                      <span key={i} className={i < g.count ? 'filled' : undefined} />
                    ))}
                  </span>
                  <span className="muted small">
                    {Math.min(g.count, g.target)} of {g.target} {g.target === 1 ? 'time' : 'times'}
                  </span>
                </span>
              </span>
            </div>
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
        <form className="weekly-add" onSubmit={submit}>
          <div className="goal-add">
            <input
              type="text"
              value={text}
              maxLength={80}
              onChange={(e) => setText(e.target.value)}
              placeholder="A goal for this week, e.g. do sport"
              aria-label="New weekly goal"
            />
            <button type="submit" className="goal-add-button" disabled={!text.trim()}>
              Add
            </button>
          </div>
          <div className="times-stepper">
            <button
              type="button"
              aria-label="Fewer times"
              disabled={times <= 1}
              onClick={() => setTimes((t) => Math.max(1, t - 1))}
            >
              −
            </button>
            <span>
              <strong>{times}</strong> {times === 1 ? 'time' : 'times'} a week
            </span>
            <button
              type="button"
              aria-label="More times"
              disabled={times >= MAX_TIMES}
              onClick={() => setTimes((t) => Math.min(MAX_TIMES, t + 1))}
            >
              +
            </button>
          </div>
        </form>
      )}
      {week.goals.length > 0 && (
        <p className="muted small weekly-hint">Pick them into today's goals: each tick there counts once.</p>
      )}
      {error && <p className="error small">{error}</p>}
    </section>
  )
}

import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { tzOffset } from '../lib/tzOffset'
import { Kernel } from './Kernel'

const DAY_MS = 24 * 60 * 60 * 1000

function whenText(daysAgo: number) {
  if (daysAgo === 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  const day = new Date(Date.now() - daysAgo * DAY_MS).toLocaleDateString(undefined, { weekday: 'long' })
  return `On ${day}`
}

/**
 * How a day went, full screen: right after its last goal is ticked, or the next time the app
 * opens. Opening the app also writes the results of days that ended with goals left.
 */
export function DayResult() {
  const offset = tzOffset()
  const settle = useMutation(api.board.settle)
  const markSeen = useMutation(api.board.markResultSeen)
  const result = useQuery(api.board.unseenResult, { tzOffset: offset })
  // Hide a result right away on tap, without waiting for the server.
  const [closed, setClosed] = useState<Id<'dayResults'>[]>([])

  useEffect(() => {
    void settle({ tzOffset: offset }).catch(() => {})
  }, [settle, offset])

  if (!result || closed.includes(result._id)) return null

  const close = () => {
    setClosed((c) => [...c, result._id])
    void markSeen({ resultId: result._id }).catch(() => {})
  }

  const kernels = [
    { label: 'Half your goals', earned: result.kernels >= 1 },
    { label: '¾ of your goals', earned: result.kernels >= 2 },
    { label: 'Up on time', earned: result.wake },
  ]
  const total = kernels.filter((k) => k.earned).length
  const allDone = result.done === result.total

  return (
    <div className="gift-overlay step-overlay" role="dialog" aria-label={`${whenText(result.daysAgo)}'s result`}>
      <p className="gift-overlay-title">
        {result.daysAgo === 0 ? 'All done for today! 🎉' : `${whenText(result.daysAgo)}`}
      </p>
      <p className="day-result-goals">
        {allDone ? `You did all ${result.total} of your goals` : `You did ${result.done} of ${result.total} goals`}
      </p>

      <ul className="day-result-kernels">
        {kernels.map((k, i) => (
          <li key={k.label} className={k.earned ? 'earned' : undefined} style={{ animationDelay: `${i * 0.15}s` }}>
            <Kernel size={40} empty={!k.earned} />
            <span>{k.label}</span>
          </li>
        ))}
      </ul>

      <p className="step-square">
        {total > 0 ? (
          <span className="step-earned">
            +{total} <Kernel size={16} /> {total === 1 ? 'kernel' : 'kernels'}
          </span>
        ) : (
          "Some days are like that. Tomorrow's a new day 💜"
        )}
      </p>

      <div className="gift-overlay-actions">
        <button type="button" className="secondary" onClick={close}>
          Lovely 💜
        </button>
      </div>
    </div>
  )
}

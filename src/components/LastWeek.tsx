import { useQuery } from 'convex/react'
import { ChevronRight, History } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { useToday } from '../lib/useToday'

const SENT = { gift: 'a gift', voice: 'a voice message', postcard: 'a postcard' } as const

/** A row on the Goals page that opens: what got done last week, and how often. Not there when nothing was ticked. */
export function LastWeek() {
  const last = useQuery(api.weeklyGoals.lastWeek, useToday())
  const [open, setOpen] = useState(false)

  if (!last || (last.goals.length === 0 && last.support === null)) return null
  const ticks = last.goals.reduce((sum, g) => sum + g.count, 0)

  return (
    <div className="fold">
      <button type="button" className="row" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="row-icon tint-green" aria-hidden="true">
          <History size={24} />
        </span>
        <span className="row-text">
          <strong>Last week</strong>
          <span className="row-sub">
            {ticks > 0 ? `You ticked ${ticks} ${ticks === 1 ? 'goal' : 'goals'}` : 'You supported a buddy'}
          </span>
        </span>
        <ChevronRight className="row-go" size={20} aria-hidden="true" />
      </button>
      {open && (
        <ul className="last-week">
          {last.goals.map((g) => (
            <li key={g.text}>
              <span>{g.text}</span>
              <span className="muted small">{g.count === 1 ? 'once' : `${g.count} times`}</span>
            </li>
          ))}
          {last.support && (
            <li>
              <span>Supported a buddy</span>
              <span className="muted small">sent {SENT[last.support]}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

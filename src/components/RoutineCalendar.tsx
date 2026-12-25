import { useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { DAY_MS } from '../../convex/days'
import { WEEKDAYS } from '../lib/clockTime'

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** A month with a sun for each morning and a moon for each evening. Other days simply stay blank. */
export function RoutineCalendar() {
  const [today] = useState(() => new Date())
  // 0 = this month, -1 = last month, …
  const [back, setBack] = useState(0)
  const month = new Date(today.getFullYear(), today.getMonth() + back, 1)
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const first = Date.UTC(month.getFullYear(), month.getMonth(), 1) / DAY_MS
  const data = useQuery(api.routines.calendar, { from: first, to: first + length - 1 })
  const blanks = (month.getDay() + 6) % 7
  const name = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const mornings = data?.morning.length ?? 0
  const evenings = data?.evening.length ?? 0

  return (
    <section className="card routine-calendar" aria-label="Your mornings and evenings">
      <div className="routine-month">
        <button type="button" className="page-arrow" aria-label="Previous month" onClick={() => setBack(back - 1)}>
          ‹
        </button>
        <h2>{name}</h2>
        <button
          type="button"
          className="page-arrow"
          aria-label="Next month"
          disabled={back === 0}
          onClick={() => setBack(back + 1)}
        >
          ›
        </button>
      </div>
      <ol className="routine-days">
        {WEEKDAYS.map((d) => (
          <li key={d.name} className="routine-weekday" aria-hidden="true">
            {d.name.slice(0, 2)}
          </li>
        ))}
        {Array.from({ length }, (_, i) => {
          const sun = data?.morning.includes(first + i)
          const moon = data?.evening.includes(first + i)
          return (
            <li
              key={i}
              className={back === 0 && i + 1 === today.getDate() ? 'routine-day today' : 'routine-day'}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
            >
              <span className="routine-date">{i + 1}</span>
              <span className="routine-marks">
                {sun && <span role="img" aria-label="morning done">☀️</span>}
                {moon && <span role="img" aria-label="evening done">🌙</span>}
              </span>
            </li>
          )
        })}
      </ol>
      {data && (mornings > 0 || evenings > 0) && (
        <p className="muted small center-text">
          {[mornings > 0 && count(mornings, 'morning'), evenings > 0 && count(evenings, 'evening')]
            .filter(Boolean)
            .join(' and ')}{' '}
          {back === 0 ? 'this month' : 'that month'}
        </p>
      )}
    </section>
  )
}

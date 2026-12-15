import { useMutation, useQuery } from 'convex/react'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import { useNow } from '../lib/useNow'

/** Shown Monday first; stored Sunday first (JS getDay order). */
const DAYS = [
  { index: 1, name: 'Monday' },
  { index: 2, name: 'Tuesday' },
  { index: 3, name: 'Wednesday' },
  { index: 4, name: 'Thursday' },
  { index: 5, name: 'Friday' },
  { index: 6, name: 'Saturday' },
  { index: 0, name: 'Sunday' },
]
/** A day switched on from "no wake-up" starts at this time. */
const NEW_DAY_MINUTE = 7 * 60 + 30

function minuteToTime(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

/** "07:32" → 450 (rounded to 5 minutes, the steps the wake-up check runs in). */
function timeToMinute(value: string): number | null {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return (h * 60 + Math.round(m / 5) * 5) % (24 * 60)
}

function clock(t: number) {
  return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** On the Corn Path: how this morning went, and a wake-up time for each day of the week. */
export function WakeUpCard() {
  const schedule = useQuery(api.wakeUp.mySchedule)
  const today = useQuery(api.wakeUp.myToday)
  const setSchedule = useMutation(api.wakeUp.setSchedule)
  const answer = useMutation(api.wakeUp.answer)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const now = useNow(60_000)

  // Travelled? Keep the wake-up times on this phone's local time.
  useEffect(() => {
    if (schedule?.on && schedule.timeZone !== timeZone) {
      void setSchedule({ on: true, times: schedule.times, timeZone })
    }
  }, [schedule, timeZone, setSchedule])

  if (!schedule) return null
  const save = (on: boolean, times = schedule.times) => void setSchedule({ on, times, timeZone }).catch(() => {})
  const setDay = (index: number, minute: number | null) => save(true, schedule.times.map((t, i) => (i === index ? minute : t)))
  const todayTime = schedule.times[new Date(now).getDay()]

  let status
  if (today?.answer === 'on_time') {
    status = (
      <p className="wake-status good">
        ☀️ You woke up on time today{today.answeredAt ? ` (${clock(today.answeredAt)})` : ''}.
      </p>
    )
  } else if (today?.answer === 'late') {
    status = <p className="wake-status">You got up today, a bit later than planned. That's okay 💜</p>
  } else if (today) {
    status = (
      <div className="wake-status">
        <p>Good morning! Did you wake up?</p>
        <div className="wake-answers">
          <button type="button" className="chip" onClick={() => void answer({ wakeDayId: today._id, answer: 'on_time' })}>
            Yes, on time ☀️
          </button>
          <button type="button" className="chip" onClick={() => void answer({ wakeDayId: today._id, answer: 'late' })}>
            Yes, but late
          </button>
        </div>
      </div>
    )
  } else if (schedule.on) {
    status = (
      <p className="wake-status muted small">
        {todayTime === null || todayTime === undefined
          ? 'No wake-up time today. Sleep in 😴'
          : `Today's wake-up time is ${minuteToTime(todayTime)}.`}
      </p>
    )
  }

  return (
    <section className="card wake-card">
      <h2>Wake-up time</h2>
      {status}
      <label className="toggle-row">
        <input type="checkbox" checked={schedule.on} onChange={(e) => save(e.target.checked)} />
        <span>
          <strong>Ask me if I woke up</strong>
          <span className="muted small">
            A notification at your time. Buddies who also have a wake-up time see a pop-up if you haven't said yes 30
            minutes later, and can nudge you.
          </span>
        </span>
      </label>
      {schedule.on && (
        <ul className="wake-days">
          {DAYS.map(({ index, name }) => {
            const minute = schedule.times[index]
            const on = minute !== null && minute !== undefined
            return (
              <li key={index}>
                <label className="wake-day">
                  <input type="checkbox" checked={on} onChange={(e) => setDay(index, e.target.checked ? NEW_DAY_MINUTE : null)} />
                  <span>{name}</span>
                </label>
                {on ? (
                  <input
                    type="time"
                    className="wake-time-input"
                    step={300}
                    aria-label={`Wake-up time on ${name}`}
                    value={minuteToTime(minute)}
                    onChange={(e) => {
                      const next = timeToMinute(e.target.value)
                      if (next !== null) setDay(index, next)
                    }}
                  />
                ) : (
                  <span className="muted small">No wake-up</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

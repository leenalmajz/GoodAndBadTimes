import { useMutation, useQuery } from 'convex/react'
import { AlarmClock, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { WEEKDAYS, minuteToTime, timeToMinute } from '../lib/clockTime'
import { useRoutines } from '../lib/routines'
import { useNow } from '../lib/useNow'

/** A day switched on from "no wake-up" starts at this time. */
const NEW_DAY_MINUTE = 7 * 60 + 30

function clock(t: number) {
  return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** The one time every day has, or null when days differ or some are off. */
function everydayTime(times: (number | null)[]) {
  const first = times[0]
  return first !== null && first !== undefined && times.every((t) => t === first) ? first : null
}

/** A row on the Goals page, folded by default: how this morning went, and the wake-up time (every day, or per weekday). */
export function WakeUpCard({ onStartMorning }: { onStartMorning: () => void }) {
  const schedule = useQuery(api.wakeUp.mySchedule)
  const today = useQuery(api.wakeUp.myToday)
  const setSchedule = useMutation(api.wakeUp.setSchedule)
  const answer = useMutation(api.wakeUp.answer)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const now = useNow(60_000)
  const routine = useRoutines()?.morning
  const [open, setOpen] = useState(false)
  // Per-day view: chosen with "Customize days", or already in use when the days differ.
  const [perDay, setPerDay] = useState<boolean | null>(null)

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
  const everyday = everydayTime(schedule.times)
  const showDays = perDay ?? everyday === null

  /** Back to one time for every day: the first day's time that is set (Monday first), else 7:30. */
  const useEveryday = () => {
    const first = WEEKDAYS.map((d) => schedule.times[d.index]).find((t) => t !== null && t !== undefined) ?? NEW_DAY_MINUTE
    save(true, Array<number>(7).fill(first))
    setPerDay(false)
  }

  let summary: string
  if (today?.answer === 'on_time') summary = '☀️ Up on time today'
  else if (today?.answer === 'late') summary = 'Up today 💜'
  else if (today) summary = 'Did you wake up?'
  else if (!schedule.on) summary = 'Off'
  else if (everyday !== null) summary = `${minuteToTime(everyday)} every day`
  else summary = todayTime === null || todayTime === undefined ? 'No wake-up today' : `Today at ${minuteToTime(todayTime)}`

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
  }

  return (
    <div className="wake-card">
      <button type="button" className="row" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="row-icon tint-gold" aria-hidden="true">
          <AlarmClock size={24} />
        </span>
        <span className="row-text">
          <strong>Wake-up time</strong>
          <span className="row-sub">{summary}</span>
        </span>
        <ChevronRight className="row-go" size={20} aria-hidden="true" />
      </button>

      {open && (
        <div className="wake-body">
          {status}
          {(today?.answer === 'on_time' || today?.answer === 'late') && routine?.onToday && !routine.run?.finished && (
            <button type="button" className="secondary" onClick={onStartMorning}>
              Start my morning
            </button>
          )}
          <label className="toggle-row">
            <input type="checkbox" checked={schedule.on} onChange={(e) => save(e.target.checked)} />
            <span>
              <strong>Ask me if I woke up</strong>
              <span className="muted small">
                A notification at your time. Buddies who also have a wake-up time see a pop-up if you haven't said yes
                30 minutes later, and can nudge you.
              </span>
            </span>
          </label>

          {schedule.on && !showDays && (
            <>
              <div className="wake-days">
                <div className="wake-row">
                  <span className="wake-day">Every day</span>
                  <input
                    type="time"
                    className="wake-time-input"
                    step={300}
                    aria-label="Wake-up time every day"
                    value={minuteToTime(everyday ?? NEW_DAY_MINUTE)}
                    onChange={(e) => {
                      const next = timeToMinute(e.target.value)
                      if (next !== null) save(true, Array<number>(7).fill(next))
                    }}
                  />
                </div>
              </div>
              <button type="button" className="link-button wake-switch" onClick={() => setPerDay(true)}>
                Customize days
              </button>
            </>
          )}

          {schedule.on && showDays && (
            <>
              <ul className="wake-days">
                {WEEKDAYS.map(({ index, name }) => {
                  const minute = schedule.times[index]
                  const on = minute !== null && minute !== undefined
                  return (
                    <li key={index} className="wake-row">
                      <label className="wake-day">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) => setDay(index, e.target.checked ? NEW_DAY_MINUTE : null)}
                        />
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
              <button type="button" className="link-button wake-switch" onClick={useEveryday}>
                Same time every day
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

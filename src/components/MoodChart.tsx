import { useQuery } from 'convex/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { moodLabel } from '../emotions'
import { MyMoodPortrait } from './MoodPortrait'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

type Range = 'day' | 'week' | 'month'
const RANGES: { id: Range; label: string }[] = [
  { id: 'day', label: '24 hours' },
  { id: 'week', label: '7 days' },
  { id: 'month', label: 'Month' },
]

/** One dot: a check-in (24 hours) or a day's average (7 days, month). */
type Point = { at: number; score: number; count: number }

const HEIGHT = 180
const PAD = { top: 12, right: 14, bottom: 26, left: 34 }

function startOfDay(t: number) {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** The window shown, and where the x-axis labels go. */
function windowOf(range: Range, now: number) {
  if (range === 'day') {
    const end = now
    const start = now - DAY
    const ticks = []
    // Every 6 hours, on the hour.
    const first = new Date(start)
    first.setMinutes(0, 0, 0)
    first.setHours(Math.ceil((first.getHours() + 1) / 6) * 6)
    for (let t = first.getTime(); t <= end; t += 6 * HOUR) ticks.push(t)
    return { start, end, ticks }
  }
  const days = range === 'week' ? 7 : 30
  const start = startOfDay(now) - (days - 1) * DAY
  const end = startOfDay(now) + DAY
  const ticks = []
  const step = range === 'week' ? 1 : 7
  for (let i = range === 'week' ? 0 : 2; i < days; i += step) ticks.push(start + i * DAY + DAY / 2)
  return { start, end, ticks }
}

function tickLabel(range: Range, t: number) {
  if (range === 'day') return new Date(t).toLocaleTimeString([], { hour: 'numeric' })
  if (range === 'week') return new Date(t).toLocaleDateString([], { weekday: 'short' })
  return new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

function pointLabel(range: Range, p: Point) {
  const when =
    range === 'day'
      ? new Date(p.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : new Date(p.at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  return { when, mood: moodLabel(p.score), note: p.count > 1 ? `Average of ${p.count} check-ins` : null }
}

/** Raw check-ins for 24 hours; one averaged dot per day otherwise. */
function toPoints(range: Range, logs: { at: number; score: number }[]): Point[] {
  if (range === 'day') return logs.map((l) => ({ ...l, count: 1 }))
  const days = new Map<number, number[]>()
  for (const l of logs) {
    const d = startOfDay(l.at)
    days.set(d, [...(days.get(d) ?? []), l.score])
  }
  return [...days.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, scores]) => ({
      at: d + DAY / 2,
      score: Math.round(scores.reduce((s, x) => s + x, 0) / scores.length),
      count: scores.length,
    }))
}

/** "14:30", with "Yesterday" in front when the 24-hour list reaches back into yesterday. */
function checkInTime(at: number, markYesterday: boolean) {
  const time = new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return markYesterday && startOfDay(at) < startOfDay(Date.now()) ? `Yesterday, ${time}` : time
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** How your mood has gone: a line over the last 24 hours, 7 days or month. */
export function MoodChart() {
  const [range, setRange] = useState<Range>('week')
  // Fixed per tab, so the query doesn't change on every render; new check-ins still arrive live.
  const [now, setNow] = useState(() => Date.now())
  const win = useMemo(() => windowOf(range, now), [range, now])
  const logs = useQuery(api.moodLogs.since, { since: win.start })
  const points = useMemo(() => toPoints(range, logs ?? []), [range, logs])
  const [boxRef, width] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  // 7 days / month: the day whose check-ins are listed (the latest day with any, until one is tapped).
  const [pickedDay, setPickedDay] = useState<number | null>(null)
  const latestDay = points.length > 0 ? startOfDay(points.at(-1)!.at) : null
  const shownDay = range === 'day' ? null : (pickedDay ?? latestDay)
  const listed = (logs ?? [])
    .filter((l) => shownDay === null || startOfDay(l.at) === shownDay)
    .slice()
    .reverse()

  const plotW = Math.max(100, width - PAD.left - PAD.right)
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (t: number) => PAD.left + ((t - win.start) / (win.end - win.start)) * plotW
  const y = (score: number) => PAD.top + (1 - score / 100) * plotH

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.at).toFixed(1)},${y(p.score).toFixed(1)}`).join('')
  const area =
    points.length > 1
      ? `${line}L${x(points.at(-1)!.at).toFixed(1)},${y(0)}L${x(points[0].at).toFixed(1)},${y(0)}Z`
      : ''
  const average = points.length > 0 ? Math.round(points.reduce((s, p) => s + p.score, 0) / points.length) : null
  const checkIns = logs?.length ?? 0
  const hovered = hover !== null ? points[hover] : null

  /** The dot nearest the finger or pointer, along the time axis. */
  const nearest = (clientX: number, svg: SVGSVGElement) => {
    const px = clientX - svg.getBoundingClientRect().left
    let best: number | null = null
    let bestDist = Infinity
    points.forEach((p, i) => {
      const d = Math.abs(x(p.at) - px)
      if (d < bestDist) {
        best = i
        bestDist = d
      }
    })
    return bestDist <= 40 ? best : null
  }

  return (
    <section className="card mood-chart">
      <div className="mood-chart-head">
        <h2>Your mood</h2>
        <div className="mood-tabs" role="tablist" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={range === r.id}
              className="mood-tab"
              onClick={() => {
                setRange(r.id)
                setNow(Date.now())
                setHover(null)
                setPickedDay(null)
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <p className="muted small mood-chart-sub">
        {logs === undefined
          ? 'Loading…'
          : average === null
            ? 'No check-ins in this time.'
            : `Mostly ${moodLabel(average).toLowerCase()} · ${checkIns} check-in${checkIns === 1 ? '' : 's'}`}
      </p>

      <div className="mood-plot" ref={boxRef}>
        {/* Faces instead of numbers up the side: low, middle, high. */}
        {[100, 50, 0].map((s) => (
          <span key={s} className="mood-axis-face" style={{ top: y(s) - 11 }} aria-hidden="true">
            <MyMoodPortrait score={s === 100 ? 100 : s === 0 ? 5 : 50} size={24} />
          </span>
        ))}
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={
            average === null
              ? 'Mood chart: no check-ins in this time'
              : `Mood chart: mostly ${moodLabel(average).toLowerCase()}, ${points.length} points`
          }
          onPointerMove={(e) => setHover(nearest(e.clientX, e.currentTarget))}
          onPointerDown={(e) => {
            const i = nearest(e.clientX, e.currentTarget)
            setHover(i)
            if (i !== null && range !== 'day') setPickedDay(startOfDay(points[i].at))
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setHover(null)
          }}
        >
          {[0, 50, 100].map((s) => (
            <line key={s} className="mood-grid" x1={PAD.left} x2={PAD.left + plotW} y1={y(s)} y2={y(s)} />
          ))}
          {win.ticks.map((t) => (
            <text key={t} className="mood-tick" x={x(t)} y={HEIGHT - 8} textAnchor="middle">
              {tickLabel(range, t)}
            </text>
          ))}
          {area && <path className="mood-area" d={area} />}
          {points.length > 1 && <path className="mood-line" d={line} />}
          {hovered && <line className="mood-crosshair" x1={x(hovered.at)} x2={x(hovered.at)} y1={PAD.top} y2={y(0)} />}
          {points.map((p, i) => (
            <circle
              key={p.at}
              className={shownDay !== null && startOfDay(p.at) === shownDay ? 'mood-dot mood-dot-picked' : 'mood-dot'}
              cx={x(p.at)}
              cy={y(p.score)}
              r={hover === i || (shownDay !== null && startOfDay(p.at) === shownDay) ? 6 : points.length > 20 ? 3 : 4}
            />
          ))}
        </svg>
        {hovered && (
          <div
            className="mood-tooltip"
            style={{
              left: Math.min(Math.max(x(hovered.at), 70), width - 70),
              // Above the dot, or below it when the dot is near the top.
              top: y(hovered.score) > 70 ? y(hovered.score) - 64 : y(hovered.score) + 14,
            }}
          >
            <MyMoodPortrait score={hovered.score} size={30} />
            <span>
              <strong>{pointLabel(range, hovered).mood}</strong>
              <span className="muted small">
                {pointLabel(range, hovered).when}
                {pointLabel(range, hovered).note && ` · ${pointLabel(range, hovered).note}`}
              </span>
            </span>
          </div>
        )}
      </div>

      <div className="mood-list">
        <h3>
          {range === 'day'
            ? 'Check-ins in the last 24 hours'
            : shownDay === null
              ? 'Check-ins'
              : new Date(shownDay).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
        </h3>
        {range !== 'day' && points.length > 1 && <p className="muted small">Tap a day on the chart to see its check-ins.</p>}
        {logs === undefined ? null : listed.length === 0 ? (
          <p className="muted small">No check-ins yet.</p>
        ) : (
          <ul className="recent">
            {listed.map((log) => (
              <li key={log._id}>
                <MyMoodPortrait score={log.score} size={40} />
                <div>
                  <div className="recent-top">
                    <strong>{moodLabel(log.score)}</strong>
                    <span className="muted small">{checkInTime(log.at, range === 'day')}</span>
                  </div>
                  {log.emotions.length > 0 && <div className="muted small">{log.emotions.join(' · ')}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* The same data as a table, for screen readers. */}
      <table className="sr-only">
        <caption>Your mood, {RANGES.find((r) => r.id === range)?.label}</caption>
        <thead>
          <tr>
            <th>When</th>
            <th>Mood</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => {
            const l = pointLabel(range, p)
            return (
              <tr key={p.at}>
                <td>{l.when}</td>
                <td>
                  {l.mood}
                  {l.note && ` (${l.note})`}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

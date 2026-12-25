import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import {
  EVENING_EARLIEST,
  EVENING_LATEST,
  MAX_STEPS,
  MAX_STEP_MINUTES,
  MAX_STEP_NAME,
  type RoutineKind,
  type RoutineLink,
  type RoutineStep,
} from '../../convex/routineSteps'
import { WEEKDAYS, minuteToTime, timeToMinute } from '../lib/clockTime'
import { errorText } from '../lib/errorText'
import { ROUTINE_NAMES, stepsText } from '../lib/routines'
import { tzOffset } from '../lib/tzOffset'

type Settings = NonNullable<FunctionReturnType<typeof api.routines.settings>>['morning']

const LINKS: { id: RoutineLink; name: string }[] = [
  { id: 'breathing', name: 'Breathing' },
  { id: 'checkin', name: 'Check-in' },
  { id: 'journal', name: 'Journal' },
  { id: 'goals', name: 'Goals' },
]

/** Set up the morning and evening routine: on or off, days, evening time, and the steps. */
export function RoutineSettings({ kind: first, onBack }: { kind: RoutineKind; onBack: () => void }) {
  const saved = useQuery(api.routines.settings)
  const save = useMutation(api.routines.save)
  const [kind, setKind] = useState(first)
  // Changes not saved yet, per routine.
  const [drafts, setDrafts] = useState<Partial<Record<RoutineKind, Settings>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  if (!saved) return <main className="screen center muted">Loading…</main>
  const routine = drafts[kind] ?? saved[kind]
  const changed = Object.keys(drafts).length > 0
  const set = (patch: Partial<Settings>) => {
    setDone(false)
    setDrafts((d) => ({ ...d, [kind]: { ...(d[kind] ?? saved[kind]), ...patch } }))
  }

  const saveAll = async () => {
    setBusy(true)
    setError('')
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    try {
      for (const k of ['morning', 'evening'] as const) {
        const draft = drafts[k]
        if (!draft) continue
        // Show the routine a problem belongs to.
        setKind(k)
        await save({ kind: k, ...draft, timeZone, tzOffset: tzOffset() })
        setDrafts((d) => ({ ...d, [k]: undefined }))
      }
      setDrafts({})
      setDone(true)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen checkin">
      <button
        type="button"
        className="link-button back"
        onClick={() => {
          if (!changed || confirm('Leave without saving your changes?')) onBack()
        }}
      >
        ← Back
      </button>
      <section>
        <h1>Your routines</h1>
        <p className="muted">
          Doing half the steps earns a kernel. On a hard day there is a tiny version, where one step is enough.
        </p>
      </section>

      <div className="chips routine-tabs" role="group" aria-label="Which routine">
        {(['morning', 'evening'] as const).map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={k === kind} onClick={() => setKind(k)}>
            {k === 'morning' ? '☀️ Morning' : '🌙 Evening'}
          </button>
        ))}
      </div>

      <section className="card">
        <label className="toggle-row routine-on">
          <input type="checkbox" checked={routine.on} onChange={(e) => set({ on: e.target.checked })} />
          <span>
            <strong>{ROUTINE_NAMES[kind]}</strong>
            <span className="muted small routine-hint">
              {kind === 'morning'
                ? 'Offered when you say you’re up, and on Home.'
                : 'A notification at your time, instead of the journal reminder that evening.'}
            </span>
          </span>
        </label>
        <div className="routine-weekdays" role="group" aria-label="Days">
          {WEEKDAYS.map(({ index, name }) => (
            <button
              key={index}
              type="button"
              className="chip"
              aria-label={name}
              aria-pressed={routine.days[index]}
              onClick={() => set({ days: routine.days.map((d, i) => (i === index ? !d : d)) })}
            >
              {name.slice(0, 2)}
            </button>
          ))}
        </div>
        {kind === 'evening' && (
          <label className="wake-row">
            <span className="wake-day">Starts at</span>
            <input
              type="time"
              className="wake-time-input routine-time"
              step={300}
              min={minuteToTime(EVENING_EARLIEST)}
              max={minuteToTime(EVENING_LATEST)}
              value={minuteToTime(routine.minute)}
              onChange={(e) => {
                const minute = timeToMinute(e.target.value)
                if (minute !== null) set({ minute })
              }}
            />
          </label>
        )}
      </section>

      <Steps key={kind} steps={routine.steps} onChange={(steps) => set({ steps })} />

      <div className="routine-save">
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="primary" disabled={!changed || busy} onClick={() => void saveAll()}>
          {done && !changed ? 'Saved 💜' : 'Save'}
        </button>
      </div>
    </main>
  )
}

type Drag = { from: number; to: number; startY: number; dy: number; tops: number[]; height: number }

function Steps({ steps, onChange }: { steps: RoutineStep[]; onChange: (steps: RoutineStep[]) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const list = useRef<HTMLUListElement>(null)

  const move = (from: number, to: number) => {
    if (to < 0 || to >= steps.length || from === to) return
    const next = [...steps]
    next.splice(to, 0, ...next.splice(from, 1))
    onChange(next)
  }
  const patch = (id: string, change: Partial<RoutineStep>) =>
    onChange(steps.map((s) => (s.id === id ? { ...s, ...change } : s)))
  const add = () => {
    const id = Math.random().toString(36).slice(2, 10)
    onChange([...steps, { id, emoji: '✨', name: '', tiny: false }])
    setOpen(id)
  }

  const onDown = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    if (!list.current || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const rects = [...list.current.children].map((c) => c.getBoundingClientRect())
    setDrag({ from: i, to: i, startY: e.clientY, dy: 0, tops: rects.map((r) => r.top), height: rects[i].height })
  }
  const onMove = (e: PointerEvent) => {
    if (!drag) return
    const dy = e.clientY - drag.startY
    // It takes the place of the row its middle is over.
    const middle = drag.tops[drag.from] + dy + drag.height / 2
    const to = Math.max(0, drag.tops.filter((top) => top <= middle).length - 1)
    setDrag({ ...drag, dy, to })
  }
  const onUp = () => {
    if (drag) move(drag.from, drag.to)
    setDrag(null)
  }
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    move(i, e.key === 'ArrowUp' ? i - 1 : i + 1)
  }
  /** The dragged row follows the finger; the ones it passes make room. */
  const offsetOf = (i: number) => {
    if (!drag) return undefined
    if (i === drag.from) return `translateY(${drag.dy}px)`
    const gap = drag.height + 8
    if (i > drag.from && i <= drag.to) return `translateY(${-gap}px)`
    if (i < drag.from && i >= drag.to) return `translateY(${gap}px)`
    return undefined
  }

  return (
    <section className="routine-steps">
      <div className="routine-steps-head">
        <h2>Steps</h2>
        <span className="muted small">{stepsText(steps)}</span>
      </div>
      <ul ref={list} className={drag ? 'dragging' : undefined}>
        {steps.map((s, i) => (
          <li key={s.id} className={drag?.from === i ? 'dragged' : undefined} style={{ transform: offsetOf(i) }}>
            <div className="routine-row">
              <button
                type="button"
                className="routine-handle"
                aria-label={`Move ${s.name || 'this step'}: drag, or use the up and down arrow keys`}
                onPointerDown={(e) => onDown(e, i)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => onKey(e, i)}
              >
                ⠿
              </button>
              <button
                type="button"
                className="routine-row-main"
                aria-expanded={open === s.id}
                onClick={() => setOpen(open === s.id ? null : s.id)}
              >
                <span aria-hidden="true">{s.emoji}</span>
                <span className="routine-row-name">{s.name || 'New step'}</span>
                <span className="muted small">
                  {[s.tiny && 'tiny', s.minutes !== undefined && `${s.minutes} min`].filter(Boolean).join(' · ')}
                </span>
                <span className="wake-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </div>
            {open === s.id && (
              <div className="routine-edit">
                <div className="routine-edit-name">
                  <input
                    type="text"
                    aria-label="Emoji"
                    value={s.emoji}
                    maxLength={16}
                    onChange={(e) => patch(s.id, { emoji: e.target.value })}
                  />
                  <input
                    type="text"
                    aria-label="Name"
                    placeholder="What is this step?"
                    value={s.name}
                    maxLength={MAX_STEP_NAME}
                    onChange={(e) => patch(s.id, { name: e.target.value })}
                  />
                </div>
                <label className="routine-field">
                  <span>Minutes (blank for no timer)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={s.minutes ?? ''}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/\D/g, ''))
                      patch(s.id, { minutes: n > 0 ? Math.min(n, MAX_STEP_MINUTES) : undefined })
                    }}
                  />
                </label>
                <label className="routine-field">
                  <span>Opens in the app</span>
                  <select
                    value={s.link ?? ''}
                    onChange={(e) => patch(s.id, { link: LINKS.find((l) => l.id === e.target.value)?.id })}
                  >
                    <option value="">Nothing</option>
                    {LINKS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="toggle-row">
                  <input type="checkbox" checked={s.tiny} onChange={(e) => patch(s.id, { tiny: e.target.checked })} />
                  <span>Keep in the tiny version for hard days</span>
                </label>
                <div className="routine-edit-actions">
                  <button type="button" className="chip" disabled={i === 0} onClick={() => move(i, i - 1)}>
                    ↑ Up
                  </button>
                  <button type="button" className="chip" disabled={i === steps.length - 1} onClick={() => move(i, i + 1)}>
                    ↓ Down
                  </button>
                  <button
                    type="button"
                    className="link-button delete-link"
                    disabled={steps.length === 1}
                    onClick={() => onChange(steps.filter((x) => x.id !== s.id))}
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {steps.length < MAX_STEPS && (
        <button type="button" className="secondary" onClick={add}>
          + Add a step
        </button>
      )}
    </section>
  )
}

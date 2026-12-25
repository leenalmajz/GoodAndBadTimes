import { useMutation } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { RoutineKind, RoutineLink } from '../../convex/routineSteps'
import { setAmbience, stopAmbience, unlockAudio } from '../lib/ambience'
import { errorText } from '../lib/errorText'
import { ROUTINE_NAMES, type RoutineStatus, stepsText, useRoutines } from '../lib/routines'
import { clearStepTimer } from '../lib/stepTimer'
import { tzOffset } from '../lib/tzOffset'
import { Kernel } from './Kernel'
import { RoutineCalendar } from './RoutineCalendar'
import { RoutineCob } from './RoutineCob'
import { StepTimer } from './StepTimer'
import { TodayGoals } from './TodayGoals'

type Run = NonNullable<RoutineStatus['run']>
type Act = (action: 'done' | 'later' | 'skip') => void

const OPEN_LINK: Record<RoutineLink, string> = {
  breathing: 'Open breathing',
  checkin: 'Open the check-in',
  journal: 'Open your journal',
  goals: 'Open your goals',
}

/**
 * A morning or evening routine: choose full or tiny, play it one step at a time, and the end.
 * `opened`: the linked step they just came back from.
 */
export function Routine({
  kind,
  opened,
  onBack,
  onSettings,
  onOpenLink,
}: {
  kind: RoutineKind
  opened?: string
  onBack: () => void
  onSettings: () => void
  onOpenLink: (link: RoutineLink, stepId: string, day: number) => void
}) {
  const routines = useRoutines()
  const start = useMutation(api.routines.start)
  const act = useMutation(api.routines.act)
  const [rain, setRain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => stopAmbience, [])

  const evening = kind === 'evening'
  const run = async (action: () => Promise<unknown>) => {
    // A tap is when the browser allows sound, for the timer that ends later.
    unlockAudio()
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const begin = (mode: 'full' | 'tiny') => {
    clearStepTimer()
    void run(() => start({ kind, mode, tzOffset: tzOffset() }))
  }

  const routine = routines?.[kind]
  let content
  if (!routine) content = <p className="muted">Loading…</p>
  else if (routine.run === null) {
    content = (
      <StartRoutine
        kind={kind}
        routine={routine}
        suggestTiny={routines.suggestTiny}
        busy={busy}
        onStart={begin}
        onSettings={onSettings}
      />
    )
  } else if (routine.run.finished) {
    content = <FinishedRoutine kind={kind} run={routine.run} busy={busy} onAgain={() => begin(routine.run!.mode)} />
  } else {
    const current = routine.run
    content = (
      <PlayStep
        run={current}
        evening={evening}
        busy={busy}
        opened={opened}
        onAct={(action) => {
          clearStepTimer()
          void run(() => act({ runId: current._id, stepId: current.left[0].id, action }))
        }}
        onOpenLink={(link) => onOpenLink(link, current.left[0].id, current.day)}
      />
    )
  }

  return (
    <main className={`screen checkin routine routine-${kind}`}>
      <div className="routine-top">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        {evening && (
          <button
            type="button"
            className="chip routine-rain"
            aria-pressed={rain}
            onClick={() => {
              setRain(!rain)
              setAmbience({ rain: !rain, fire: false })
            }}
          >
            🌧️ Rain
          </button>
        )}
      </div>
      {content}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </main>
  )
}

function StartRoutine({
  kind,
  routine,
  suggestTiny,
  busy,
  onStart,
  onSettings,
}: {
  kind: RoutineKind
  routine: RoutineStatus
  suggestTiny: boolean
  busy: boolean
  onStart: (mode: 'full' | 'tiny') => void
  onSettings: () => void
}) {
  const tiny = routine.steps.filter((s) => s.tiny)
  // Tiny only when it's really a shorter list.
  const hasTiny = tiny.length > 0 && tiny.length < routine.steps.length
  const suggested = suggestTiny && hasTiny
  const full = (
    <button
      key="full"
      type="button"
      className={suggested ? 'secondary' : 'primary'}
      disabled={busy}
      onClick={() => onStart('full')}
    >
      {hasTiny ? 'Full' : 'Start'}
      <span className="routine-choice-sub">{stepsText(routine.steps)}</span>
    </button>
  )
  const small = (
    <button
      key="tiny"
      type="button"
      className={suggested ? 'primary' : 'secondary'}
      disabled={busy}
      onClick={() => onStart('tiny')}
    >
      Tiny
      <span className="routine-choice-sub">{stepsText(tiny)}</span>
    </button>
  )
  return (
    <>
      <section>
        <h1>
          {kind === 'morning' ? '☀️' : '🌙'} {ROUTINE_NAMES[kind]}
        </h1>
        <p className="muted">
          {suggested
            ? 'Today seems heavy, so tiny is plenty. One step already counts 💜'
            : kind === 'morning'
              ? 'One small step at a time.'
              : 'Slowly, one thing at a time.'}
        </p>
      </section>
      <section className="card">
        <ol className="routine-list">
          {routine.steps.map((s) => (
            <li key={s.id}>
              <span aria-hidden="true">{s.emoji}</span>
              <span>{s.name}</span>
              {s.minutes !== undefined && <span className="muted small">{s.minutes} min</span>}
            </li>
          ))}
        </ol>
        <button type="button" className="link-button" onClick={onSettings}>
          Change my routine
        </button>
      </section>
      {suggested ? [small, full] : hasTiny ? [full, small] : full}
      <RoutineCalendar />
    </>
  )
}

function PlayStep({
  run,
  evening,
  busy,
  opened,
  onAct,
  onOpenLink,
}: {
  run: Run
  evening: boolean
  busy: boolean
  opened?: string
  onAct: Act
  onOpenLink: (link: RoutineLink) => void
}) {
  const step = run.left[0]
  const { link } = step
  // Not opened yet: opening it is the main button. Back from it: being done is.
  const openFirst = link !== undefined && opened !== step.id
  const next = run.left.slice(1)
  return (
    <>
      <div className="routine-stage">
        <RoutineCob done={run.done} total={run.total} />
        <p className="muted small">
          {run.done} of {run.total} done
        </p>
      </div>
      <section className="card routine-step" key={step.id}>
        <div aria-live="polite">
          <p className="routine-emoji" aria-hidden="true">
            {step.emoji}
          </p>
          <h1>{step.name}</h1>
        </div>
        {/* Linked parts of the app keep their own time. */}
        {step.minutes !== undefined && link === undefined && (
          <StepTimer step={`${run._id}:${step.id}`} minutes={step.minutes} quiet={evening} />
        )}
        <div className="routine-actions">
          {link !== undefined && (
            <button type="button" className={openFirst ? 'primary' : 'secondary'} onClick={() => onOpenLink(link)}>
              {OPEN_LINK[link]}
            </button>
          )}
          <button
            type="button"
            className={openFirst ? 'secondary' : 'primary'}
            disabled={busy}
            onClick={() => onAct('done')}
          >
            Done
          </button>
          <div className="routine-other">
            {next.length > 0 && (
              <button type="button" className="secondary" disabled={busy} onClick={() => onAct('later')}>
                Later
              </button>
            )}
            <button type="button" className="secondary" disabled={busy} onClick={() => onAct('skip')}>
              Skip
            </button>
          </div>
        </div>
      </section>
      {next.length > 0 ? (
        <section className="routine-next">
          <h2 className="section-title">Next</h2>
          <ol className="routine-list">
            {next.map((s) => (
              <li key={s.id}>
                <span aria-hidden="true">{s.emoji}</span>
                <span>{s.name}</span>
                {s.minutes !== undefined && <span className="muted small">{s.minutes} min</span>}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <p className="muted small center-text">This is the last one</p>
      )}
    </>
  )
}

function FinishedRoutine({
  kind,
  run,
  busy,
  onAgain,
}: {
  kind: RoutineKind
  run: Run
  busy: boolean
  onAgain: () => void
}) {
  const evening = kind === 'evening'
  return (
    <>
      <section className="routine-end">
        <span className={evening ? undefined : 'routine-cheer'}>
          <RoutineCob done={run.done} total={run.total} size={170} />
        </span>
        <h1>{evening ? 'Goodnight 🌙' : run.earned ? 'You did it! 🎉' : 'You were here, and that counts 💜'}</h1>
        <p className="muted">
          {evening ? 'The day is done. Nothing more to do now. Sleep well.' : 'Have a gentle, good day.'}
        </p>
        {run.earned ? (
          <p className="routine-earned">
            +1 <Kernel size={16} /> kernel
          </p>
        ) : (
          <button type="button" className="secondary" disabled={busy} onClick={onAgain}>
            Go through it again
          </button>
        )}
      </section>
      {!evening && <TodayGoals />}
      <RoutineCalendar />
    </>
  )
}

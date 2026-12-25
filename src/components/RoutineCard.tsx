import type { RoutineKind } from '../../convex/routineSteps'
import { ROUTINE_NAMES, type RoutineStatus, currentKind, stepsText, useRoutines } from '../lib/routines'
import { useNow } from '../lib/useNow'

function lineOf({ run, onToday, steps }: RoutineStatus) {
  if (run?.finished) return run.earned ? 'Done 💜' : 'You were here today 💜'
  if (run) return `${run.done} of ${run.total} done · carry on where you left off`
  return onToday ? stepsText(steps) : `Not planned today · ${stepsText(steps)}`
}

/** On Home: the routine that fits this time of day. */
export function RoutineCard({
  onOpen,
  onSettings,
}: {
  onOpen: (kind: RoutineKind) => void
  onSettings: (kind: RoutineKind) => void
}) {
  const routines = useRoutines()
  const now = useNow()

  if (!routines) return null
  const kind = currentKind(routines, now)
  const routine = routines[kind]
  const other: RoutineKind = kind === 'morning' ? 'evening' : 'morning'
  const usable = routine.on || routine.run !== null

  let title = ROUTINE_NAMES[kind]
  let line = lineOf(routine)
  if (!usable) {
    title = 'Your routines'
    line = routines[other].on
      ? `${ROUTINE_NAMES[other]} is on`
      : 'A short list for your morning and your evening, one small step at a time'
  }

  return (
    <button
      type="button"
      className={`path-card path-${kind}`}
      onClick={() => (usable ? onOpen(kind) : onSettings(kind))}
    >
      <span className="path-emoji" aria-hidden="true">
        {kind === 'morning' ? '☀️' : '🌙'}
      </span>
      <span>
        <strong>{title}</strong>
        <span className="path-sub">{line}</span>
      </span>
    </button>
  )
}

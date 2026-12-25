import { useEffect, useState } from 'react'
import { chime } from '../lib/ambience'
import { type SavedTimer, loadStepTimer, storeStepTimer } from '../lib/stepTimer'

/**
 * A step's timer. It counts to a moment, so it stays right while the phone sleeps. When it runs out a soft sound
 * plays, and then it just waits. `quiet` (evenings): no numbers, and a softer sound.
 */
export function StepTimer({ step, minutes, quiet }: { step: string; minutes: number; quiet: boolean }) {
  const [timer] = useState<SavedTimer>(() => {
    const saved = loadStepTimer()
    return saved?.step === step ? saved : { step, endsAt: Date.now() + minutes * 60_000, rang: false }
  })
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, Math.ceil((timer.endsAt - now) / 1000))

  useEffect(() => {
    storeStepTimer(timer)
    if (timer.rang) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t < timer.endsAt) return
      window.clearInterval(id)
      storeStepTimer({ ...timer, rang: true })
      chime(quiet ? 0.25 : 0.5)
    }, 250)
    return () => window.clearInterval(id)
  }, [timer, quiet])

  if (left === 0) {
    return (
      <p className="routine-timer-note" role="status">
        {quiet ? 'Whenever you’re ready 🌙' : 'Time’s up. Finish whenever you’re ready ☀️'}
      </p>
    )
  }
  if (quiet) return <p className="routine-timer-note">Take your time</p>
  return (
    <p className="routine-timer" role="timer">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </p>
  )
}

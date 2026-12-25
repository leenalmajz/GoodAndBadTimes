import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useRoutines } from '../lib/routines'
import { useNow } from '../lib/useNow'
import { BedScene } from './BedScene'
import { CharacterPortrait } from './Characters'

type Answer = 'on_time' | 'late' | 'not_yet'

/** Names joined for a sentence: "Sam", "Sam and Lea", "Sam, Lea and Mo". */
function joinNames(names: string[]) {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * "Good morning! Did you wake up?" at my wake time, until I answer. After "Not yet" it comes back 15 minutes later.
 * Once up, it offers the morning routine if that's on today. `forced`: opened from the notification, so show it now.
 */
export function WakePrompt({
  forced,
  onClose,
  onStartMorning,
}: {
  forced: boolean
  onClose: () => void
  onStartMorning: () => void
}) {
  const morning = useQuery(api.wakeUp.myMorning)
  const me = useQuery(api.users.me)
  const answer = useMutation(api.wakeUp.answer)
  const now = useNow()
  const [hiddenId, setHiddenId] = useState<Id<'wakeDays'> | null>(null)
  const [goodMorning, setGoodMorning] = useState(false)
  const routine = useRoutines()?.morning
  const offerRoutine = routine?.onToday === true && !routine.run?.finished

  useEffect(() => {
    if (!goodMorning || offerRoutine) return
    const timer = window.setTimeout(() => setGoodMorning(false), 2200)
    return () => window.clearTimeout(timer)
  }, [goodMorning, offerRoutine])

  if (goodMorning) {
    return (
      <div className="gift-overlay wake-overlay" role="dialog" aria-label="Good morning">
        <CharacterPortrait character={me?.character} accessory={me?.accessory} size={160} />
        <p className="gift-overlay-title">Good morning! Have a lovely day ☀️</p>
        {offerRoutine && (
          <div className="gift-overlay-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                setGoodMorning(false)
                onStartMorning()
              }}
            >
              Start my morning
            </button>
            <button type="button" className="secondary" onClick={() => setGoodMorning(false)}>
              Later
            </button>
          </div>
        )}
      </div>
    )
  }

  if (!morning || hiddenId === morning._id) return null
  const due =
    forced ||
    morning.answer === null ||
    (morning.answer === 'not_yet' && (morning.remindAt === null || morning.remindAt <= now))
  if (!due) return null

  const reply = (a: Answer) => {
    if (a === 'not_yet') setHiddenId(morning._id)
    else setGoodMorning(true)
    onClose()
    void answer({ wakeDayId: morning._id, answer: a }).catch(() => {})
  }

  return (
    <div className="gift-overlay wake-overlay" role="dialog" aria-label="Did you wake up?">
      <p className="gift-overlay-title">Good morning! Did you wake up?</p>
      <BedScene character={me?.character} />
      {morning.nudgedBy.length > 0 && (
        <p className="wake-note">{joinNames(morning.nudgedBy)} nudged you 💜</p>
      )}
      <div className="gift-overlay-actions">
        <button type="button" className="primary" onClick={() => reply('on_time')}>
          Yes, on time ☀️
        </button>
        <button type="button" className="secondary" onClick={() => reply('late')}>
          Yes, but late
        </button>
        <button type="button" className="secondary" onClick={() => reply('not_yet')}>
          Not yet 😴
        </button>
      </div>
    </div>
  )
}

const DISMISSED_KEY = 'sleepy-buddies-dismissed'
/** "Let them sleep" hides a buddy for an hour; after a nudge they come back in 15 minutes if still asleep. */
const LET_SLEEP_MS = 60 * 60 * 1000
const AFTER_NUDGE_MS = 15 * 60 * 1000

function loadDismissed(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}

/** When I open the app: a buddy doing wake-up time with me hasn't woken up 30 minutes after theirs. I can nudge them. */
export function SleepyBuddy() {
  const buddies = useQuery(api.wakeUp.sleepyBuddies)
  const nudge = useMutation(api.wakeUp.nudge)
  const now = useNow()
  const [dismissed, setDismissed] = useState(loadDismissed)
  const [sent, setSent] = useState<Id<'wakeDays'> | null>(null)
  const [error, setError] = useState('')

  const buddy = buddies?.find((b) => now >= b.showAt && (dismissed[b.wakeDayId] ?? 0) <= now)
  if (!buddy) return null

  const hideFor = (ms: number) => {
    // Keep only today's entries, so the list doesn't grow forever.
    const next = Object.fromEntries(Object.entries({ ...dismissed, [buddy.wakeDayId]: Date.now() + ms }).filter(([, t]) => t > Date.now()))
    setDismissed(next)
    setSent(null)
    setError('')
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
    } catch {
      // Private mode: it just shows again next time.
    }
  }

  const sendNudge = () => {
    setError('')
    navigator.vibrate?.([60, 40, 60])
    nudge({ wakeDayId: buddy.wakeDayId })
      .then(() => {
        setSent(buddy.wakeDayId)
        window.setTimeout(() => hideFor(AFTER_NUDGE_MS), 1800)
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : ''
        setError(message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? "Couldn't send the nudge. Try again.")
      })
  }

  const nudgedRecently = buddy.lastNudgeAt !== null && now - buddy.lastNudgeAt < 10 * 60 * 1000

  return (
    <div className="gift-overlay wake-overlay" role="dialog" aria-label={`${buddy.name} hasn't woken up yet`}>
      <p className="gift-overlay-title">
        <strong>{buddy.name}</strong> hasn't woken up yet
      </p>
      <BedScene key={buddy.wakeDayId} character={buddy.character} />
      {error && <p className="wake-note">{error}</p>}
      <div className="gift-overlay-actions">
        {sent === buddy.wakeDayId ? (
          <p className="wake-note center-text">Nudge sent to {buddy.name} ⏰</p>
        ) : (
          <>
            <button type="button" className="primary" onClick={sendNudge} disabled={nudgedRecently}>
              {nudgedRecently ? 'You nudged them just now' : `Nudge ${buddy.name} ⏰`}
            </button>
            <button type="button" className="secondary" onClick={() => hideFor(LET_SLEEP_MS)}>
              Let them sleep
            </button>
          </>
        )}
      </div>
    </div>
  )
}

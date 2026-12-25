import { useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { YawningPortrait } from './Characters'

/** This long in the app without a real break, and the character suggests one. */
const REST_AFTER_MS = 20 * 60 * 1000
/** Away this long counts as a break. */
const BREAK_MS = 5 * 60 * 1000
const TICK_MS = 5000
const KEY = 'purple-corn-screen-time'

type Used = { ms: number; last: number }

/** Time with the app on screen since the last break. Kept on this device, so a reload doesn't start it again. */
function load(): Used {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Used | null
    if (saved && Number.isFinite(saved.ms) && Number.isFinite(saved.last)) return saved
  } catch {
    // Private mode, or something else in there: start from now.
  }
  return { ms: 0, last: Date.now() }
}
function store(used: Used) {
  try {
    localStorage.setItem(KEY, JSON.stringify(used))
  } catch {
    // Private mode: nothing to remember.
  }
}

/** Something that shouldn't be interrupted: a pop-up, the corn being held, or typing. */
function busyNow() {
  const focused = document.activeElement
  return (
    document.querySelector('[role="dialog"], .corn-button.holding, .corn-button.sending') !== null ||
    (focused instanceof HTMLElement && focused.matches('textarea, input[type="text"], input[type="url"]'))
  )
}

/**
 * After 20 minutes in the app: "Let's rest our eyes 🌽". Only time on screen counts. `allowed`: false in the calm and
 * busy parts of the app; it then waits until they're over. `onShow`: pauses a video while it's open.
 */
export function RestReminder({
  allowed,
  onShow,
  onRest,
}: {
  allowed: boolean
  onShow: (open: boolean) => void
  onRest: () => void
}) {
  const me = useQuery(api.users.me)
  const mine = useQuery(api.sos.mine)
  const buddies = useQuery(api.sos.forMe)
  const [open, setOpen] = useState(false)
  // Not during an SOS, mine or a buddy's (or before we know).
  const calm = allowed && mine === null && buddies?.length === 0

  useEffect(() => {
    // The screen has to be free for two ticks in a row, so it never lands between two pop-ups.
    let free = 0
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      const used = load()
      const gap = now - used.last
      if (gap >= BREAK_MS) used.ms = 0
      // A longer gap means the app was hidden or the phone slept: not a break yet, but not time in the app either.
      else if (gap > 0 && gap < TICK_MS * 3) used.ms += gap
      used.last = now
      store(used)
      if (open) {
        // They took their break with this still open.
        if (gap >= BREAK_MS) {
          setOpen(false)
          onShow(false)
        }
        return
      }
      free = calm && used.ms >= REST_AFTER_MS && !busyNow() ? free + 1 : 0
      if (free < 2) return
      setOpen(true)
      onShow(true)
    }
    const id = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(id)
  }, [calm, open, onShow])

  if (!open || !calm) return null

  const close = () => {
    store({ ms: 0, last: Date.now() })
    setOpen(false)
    onShow(false)
  }

  return (
    <div className="prompt-backdrop" role="dialog" aria-label="Let's rest our eyes">
      <section className="prompt-sheet">
        <YawningPortrait character={me?.character} accessory={me?.accessory} size={130} />
        <h2>Let's rest our eyes 🌽</h2>
        <p className="muted">We've been here for a little while. Look out of the window, stretch, have some water.</p>
        <button
          type="button"
          className="primary"
          onClick={() => {
            close()
            onRest()
          }}
        >
          Okay, resting
        </button>
        <button type="button" className="secondary" onClick={close}>
          A little longer
        </button>
      </section>
    </div>
  )
}

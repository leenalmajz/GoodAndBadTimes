import { useAuthActions } from '@convex-dev/auth/react'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { minuteToTime, timeToMinute } from '../lib/clockTime'
import { clearDraft } from '../lib/journalDraft'
import { forgetOpened } from '../lib/useOpened'
import { currentSubscription, pushSupport, setAlertsWanted, subscribeDevice } from '../lib/push'
import { CharacterPortrait } from './Characters'
import { DeleteAccount } from './DeleteAccount'
import { PrivacyCard } from './PrivateLock'

type Buddy = NonNullable<FunctionReturnType<typeof api.buddies.overview>>['buddies'][number]

const REQUEST_ERRORS = {
  NOT_FOUND: "There's no one with that username. Check the spelling with them.",
  SELF: "That's your own username.",
  ALREADY: "You've already added them.",
  LIMIT: 'You can have up to 20 buddies.',
} as const

export function Buddies({ onBack }: { onBack: () => void }) {
  const overview = useQuery(api.buddies.overview)
  const me = useQuery(api.users.me)
  const request = useMutation(api.buddies.request)
  const respond = useMutation(api.buddies.respond)
  const { signOut } = useAuthActions()
  const [username, setUsername] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const all = overview?.buddies ?? []
  const incoming = all.filter((b) => b.state === 'incoming')
  const buddies = all.filter((b) => b.state !== 'incoming')
  const open = buddies.find((b) => b.linkId === openId)

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>

      {incoming.length > 0 && (
        <section className="card highlight-card">
          <h2>Buddy requests</h2>
          <ul className="people">
            {incoming.map((l) => (
              <li key={l.linkId}>
                <div>
                  <strong>{l.username}</strong>
                  <div className="muted small">wants to be buddies</div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="small-button primary-small"
                    onClick={() => void respond({ linkId: l.linkId, accept: true })}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="small-button"
                    onClick={() => void respond({ linkId: l.linkId, accept: false })}
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Your buddies</h2>
        <p className="muted small">Tap a buddy to choose what they get from you.</p>
        {buddies.length > 0 && (
          <ul className="people buddy-list">
            {buddies.map((b) => (
              <li key={b.linkId}>
                <button type="button" className="buddy-row" onClick={() => setOpenId(b.linkId)}>
                  <CharacterPortrait character={b.character} size={44} />
                  <span>
                    <strong>{b.username}</strong>
                    <span className="muted small buddy-status">
                      {b.state === 'sent' ? 'Waiting for them to accept' : b.iGrant ? '🌽 In your emergency corn' : 'Buddy ✓'}
                    </span>
                  </span>
                  <span className="buddy-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="add-emotion"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!username.trim()) return
            setBusy(true)
            setMessage(null)
            try {
              const result = await request({ username: username.trim() })
              if (result.ok) {
                setMessage({ kind: 'ok', text: `Request sent. Ask ${username.trim()} to open the app and accept it.` })
                setUsername('')
              } else {
                setMessage({ kind: 'error', text: REQUEST_ERRORS[result.reason] })
              }
            } catch {
              setMessage({ kind: 'error', text: "Couldn't send the request. Try again." })
            } finally {
              setBusy(false)
            }
          }}
        >
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Their username"
            aria-label="Buddy's username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <button type="submit" className="secondary" disabled={busy || !username.trim()}>
            Add
          </button>
        </form>
        {message && <p className={message.kind === 'error' ? 'error small' : 'small'}>{message.text}</p>}
      </section>

      {open && <BuddyCard buddy={open} onClose={() => setOpenId(null)} />}

      <AlertsOnThisDevice />

      <CheckInReminders />

      <PrivacyCard />

      <section className="card">
        <h2>Account</h2>
        <p className="muted small">
          Signed in as <strong>{me?.username ?? '…'}</strong>. Share this username with your buddy so they can add you.
        </p>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            clearDraft()
            forgetOpened()
            void signOut()
          }}
        >
          Sign out
        </button>
        {me?.username && <DeleteAccount username={me.username} />}
      </section>
    </main>
  )
}

/** One buddy in the middle of the screen: who they are, what they get from you, and removing them. Closes with ✕. */
function BuddyCard({ buddy: b, onClose }: { buddy: Buddy; onClose: () => void }) {
  const setSharing = useMutation(api.buddies.setSharing)
  const remove = useMutation(api.buddies.remove)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (what: 'emergency' | 'checkIns' | 'lowAlerts', on: boolean) => void setSharing({ linkId: b.linkId, what, on })

  return (
    <div className="buddy-card-backdrop" onClick={onClose}>
      <div className="buddy-card" role="dialog" aria-modal="true" aria-label={b.username} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="buddy-card-close" aria-label="Close" onClick={onClose}>
          ✕
        </button>
        <CharacterPortrait character={b.character} size={120} />
        <h2>{b.username}</h2>
        {b.state === 'sent' ? (
          <p className="muted small">Waiting for {b.username} to accept your request.</p>
        ) : (
          <>
            {b.theyGrant && <p className="buddy-card-they">🌽 {b.username} added you to their emergency Purple Corn</p>}
            <div className="buddy-card-settings">
              <label className="toggle-row">
                <input type="checkbox" checked={b.iGrant} onChange={(e) => set('emergency', e.target.checked)} />
                <span>
                  <strong>Emergency Purple Corn</strong>
                  <span className="muted small">They get an alert when you hold the corn.</span>
                </span>
              </label>
              <label className={`toggle-row${b.iGrant ? '' : ' disabled'}`}>
                <input
                  type="checkbox"
                  disabled={!b.iGrant}
                  checked={b.iShowCheckIns}
                  onChange={(e) => set('checkIns', e.target.checked)}
                />
                <span>
                  <strong>See how you've been</strong>
                  <span className="muted small">
                    {b.iGrant
                      ? 'With the alert, they can see your check-ins from the last 2 days, for 4 hours. Never your notes.'
                      : 'Turn on Emergency Purple Corn first.'}
                  </span>
                </span>
              </label>
              <label className="toggle-row">
                <input type="checkbox" checked={b.iSendLowAlerts} onChange={(e) => set('lowAlerts', e.target.checked)} />
                <span>
                  <strong>Feeling low heads-up</strong>
                  <span className="muted small">After a few hard days in a row, they get a gentle nudge to check in on you.</span>
                </span>
              </label>
            </div>
          </>
        )}
        <button
          type="button"
          className="secondary buddy-card-remove"
          onClick={() => {
            if (confirm(`Remove ${b.username} as your buddy?`)) {
              void remove({ linkId: b.linkId })
              onClose()
            }
          }}
        >
          {b.state === 'sent' ? 'Cancel request' : `Remove ${b.username}`}
        </button>
      </div>
    </div>
  )
}

/** Optional nudges to check in, morning, afternoon and evening. */
function CheckInReminders() {
  const me = useQuery(api.users.me)
  const setReminders = useMutation(api.users.setCheckInReminders)
  const setJournalReminder = useMutation(api.users.setJournalReminder)
  const setGoalReminder = useMutation(api.goals.setReminder)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const on = me?.checkInReminders === true
  const journalOn = me?.journalReminder === true
  const goals = me?.goalReminder

  // Travelled? Keep the reminders on this phone's local time.
  useEffect(() => {
    if (me && me.timeZone !== timeZone) {
      if (on) void setReminders({ on: true, timeZone })
      else if (journalOn) void setJournalReminder({ on: true, timeZone })
      else if (goals?.on) void setGoalReminder({ on: true, minute: goals.minute, timeZone })
    }
  }, [me, on, journalOn, goals, timeZone, setReminders, setJournalReminder, setGoalReminder])

  return (
    <section className="card">
      <h2>Reminders</h2>
      <div className="buddy-card-settings">
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={on}
            disabled={me === undefined}
            onChange={(e) => void setReminders({ on: e.target.checked, timeZone })}
          />
          <span>
            <strong>Remind me to check in</strong>
            <span className="muted small">
              A gentle notification at 9:00, 14:00 and 20:00, skipped if you checked in shortly before. Needs alerts on
              this phone.
            </span>
          </span>
        </label>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={journalOn}
            disabled={me === undefined}
            onChange={(e) => void setJournalReminder({ on: e.target.checked, timeZone })}
          />
          <span>
            <strong>Remind me to journal</strong>
            <span className="muted small">A notification at 21:00 that opens your journal.</span>
          </span>
        </label>
        <label className="toggle-row">
          <input
            type="checkbox"
            checked={goals?.on === true}
            disabled={!goals}
            onChange={(e) => goals && void setGoalReminder({ on: e.target.checked, minute: goals.minute, timeZone })}
          />
          <span>
            <strong>Remind me of my goals</strong>
            <span className="muted small">One notification, only on days when a goal is still open.</span>
          </span>
        </label>
        {goals?.on && (
          <input
            type="time"
            className="wake-time-input"
            step={300}
            aria-label="Time for the goal reminder"
            value={minuteToTime(goals.minute)}
            onChange={(e) => {
              const minute = timeToMinute(e.target.value)
              if (minute !== null) void setGoalReminder({ on: true, minute, timeZone })
            }}
          />
        )}
      </div>
    </section>
  )
}

/** Lets a buddy turn on push alerts for this phone. */
function AlertsOnThisDevice() {
  const publicKey = useQuery(api.pushStore.publicKey)
  const subscribe = useMutation(api.pushStore.subscribe)
  const unsubscribe = useMutation(api.pushStore.unsubscribe)
  const support = pushSupport()
  const [endpoint, setEndpoint] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const registered = useQuery(api.pushStore.isSubscribed, endpoint ? { endpoint } : 'skip')

  useEffect(() => {
    void currentSubscription().then((sub) => {
      setEndpoint(sub?.endpoint ?? null)
      setChecked(true)
    })
  }, [])

  const on = endpoint !== null && registered === true

  return (
    <section className="card">
      <h2>Alerts on this phone</h2>
      <p className="muted small">
        Turn this on so you get notifications from your buddies, like when someone who added you to their emergency corn holds it,
        even when the app is closed.
      </p>
      {support === 'needs-install' && (
        <p className="small">
          On iPhone, first add this app to your Home Screen: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>,
          then open it from there and come back here.
        </p>
      )}
      {support === 'unsupported' && (
        <p className="small error">This browser can't receive alerts. Try Safari on iPhone or Chrome on Android.</p>
      )}
      {support === 'supported' && publicKey === null && <p className="small error">Alerts aren't set up on the server yet.</p>}
      {support === 'supported' && publicKey && checked && (
        <>
          {on ? (
            <>
              <p className="small">✓ Alerts are on for this phone.</p>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  setError(null)
                  try {
                    const sub = await currentSubscription()
                    if (sub) {
                      await unsubscribe({ endpoint: sub.endpoint })
                      await sub.unsubscribe()
                    }
                    setAlertsWanted(null)
                    setEndpoint(null)
                  } catch {
                    setError("Couldn't turn off alerts. Try again.")
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Turn off alerts
              </button>
            </>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setError(null)
                try {
                  const sub = await subscribeDevice(publicKey)
                  await subscribe(sub)
                  setEndpoint(sub.endpoint)
                } catch (err) {
                  setError(
                    err instanceof Error && err.message === 'PERMISSION_DENIED'
                      ? 'Notifications are blocked. Allow them for this app in your phone settings, then try again.'
                      : "Couldn't turn on alerts. Try again.",
                  )
                } finally {
                  setBusy(false)
                }
              }}
            >
              Turn on alerts
            </button>
          )}
          {error && <p className="error small">{error}</p>}
        </>
      )}
    </section>
  )
}

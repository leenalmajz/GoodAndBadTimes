import { useAuthActions } from '@convex-dev/auth/react'
import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { currentSubscription, pushSupport, subscribeDevice } from '../lib/push'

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
  const remove = useMutation(api.buddies.remove)
  const setEmergency = useMutation(api.buddies.setEmergency)
  const { signOut } = useAuthActions()
  const [username, setUsername] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  const all = overview?.buddies ?? []
  const incoming = all.filter((b) => b.state === 'incoming')
  const buddies = all.filter((b) => b.state !== 'incoming')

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
        <p className="muted small">
          Tap a buddy to give them <strong>emergency rights</strong>. Only buddies with your emergency rights get the corn alert.
        </p>
        {buddies.length > 0 && (
          <ul className="people buddy-list">
            {buddies.map((b) => {
              const open = openId === b.linkId
              return (
                <li key={b.linkId} className={open ? 'open' : undefined}>
                  <button
                    type="button"
                    className="buddy-row"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : b.linkId)}
                  >
                    <span>
                      <strong>{b.username}</strong>
                      <span className="muted small buddy-status">
                        {b.state === 'sent'
                          ? 'Waiting for them to accept'
                          : [b.iGrant && '🌽 Has your emergency rights', b.theyGrant && 'You have theirs']
                              .filter(Boolean)
                              .join(' · ') || 'Buddy ✓'}
                      </span>
                    </span>
                    <span className="buddy-chevron" aria-hidden="true">
                      ›
                    </span>
                  </button>
                  {open && (
                    <div className="buddy-panel">
                      {b.state === 'accepted' ? (
                        <>
                          <label className="toggle-row">
                            <input
                              type="checkbox"
                              checked={b.iGrant}
                              onChange={(e) => void setEmergency({ linkId: b.linkId, grant: e.target.checked })}
                            />
                            Give {b.username} emergency rights
                          </label>
                          <p className="muted small">
                            They'll get an alert when you hold the corn and can see your check-ins from the last 2 days, for 4
                            hours. If you've had a few hard days in a row, they'll get a gentle heads-up to check in on you.
                          </p>
                          {b.theyGrant && (
                            <p className="small">
                              💜 {b.username} gave you their emergency rights, so you'll hear when they need you.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="muted small">Once {b.username} accepts, you can give them emergency rights here.</p>
                      )}
                      <button
                        type="button"
                        className="small-button"
                        onClick={() => {
                          if (confirm(`Remove ${b.username} as your buddy?`)) void remove({ linkId: b.linkId })
                        }}
                      >
                        {b.state === 'sent' ? 'Cancel request' : 'Remove buddy'}
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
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

      <AlertsOnThisDevice />

      <section className="card">
        <h2>Account</h2>
        <p className="muted small">
          Signed in as <strong>{me?.username ?? '…'}</strong>. Share this username with your buddy so they can add you.
        </p>
        <button type="button" className="secondary" onClick={() => void signOut()}>
          Sign out
        </button>
      </section>
    </main>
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
        Turn this on so you get notifications from your buddies, like when someone who gave you emergency rights holds their corn,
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
                  const sub = await currentSubscription()
                  if (sub) {
                    await unsubscribe({ endpoint: sub.endpoint })
                    await sub.unsubscribe()
                  }
                  setEndpoint(null)
                  setBusy(false)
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

import { useAuthActions } from '@convex-dev/auth/react'
import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { currentSubscription, pushSupport, subscribeDevice } from '../lib/push'

const REQUEST_ERRORS = {
  NOT_FOUND: "There's no one with that username. Check the spelling with them.",
  SELF: "That's your own username.",
  ALREADY: "You've already added them.",
  LIMIT: 'You can have up to 5 support buddies.',
} as const

export function Buddies({ onBack }: { onBack: () => void }) {
  const overview = useQuery(api.buddies.overview)
  const me = useQuery(api.users.me)
  const request = useMutation(api.buddies.request)
  const respond = useMutation(api.buddies.respond)
  const remove = useMutation(api.buddies.remove)
  const { signOut } = useAuthActions()
  const [username, setUsername] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const incoming = overview?.supporting.filter((l) => l.status === 'pending') ?? []
  const supporting = overview?.supporting.filter((l) => l.status === 'accepted') ?? []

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
                  <div className="muted small">wants you as their support buddy</div>
                </div>
                <div className="row-actions">
                  <button type="button" className="small-button primary-small" onClick={() => void respond({ linkId: l.linkId, accept: true })}>
                    Accept
                  </button>
                  <button type="button" className="small-button" onClick={() => void respond({ linkId: l.linkId, accept: false })}>
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Your support buddies</h2>
        <p className="muted small">
          When you hold the corn, they get an alert and can see your check-ins from the last 2 days, for 4 hours.
        </p>
        {overview && overview.myBuddies.length > 0 && (
          <ul className="people">
            {overview.myBuddies.map((l) => (
              <li key={l.linkId}>
                <div>
                  <strong>{l.username}</strong>
                  <div className="muted small">
                    {l.status === 'accepted' ? 'Your buddy ✓' : 'Waiting for them to accept'}
                  </div>
                </div>
                <button
                  type="button"
                  className="small-button"
                  onClick={() => {
                    if (confirm(`Remove ${l.username} as your support buddy?`)) void remove({ linkId: l.linkId })
                  }}
                >
                  Remove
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

      {supporting.length > 0 && (
        <section className="card">
          <h2>People you support</h2>
          <ul className="people">
            {supporting.map((l) => (
              <li key={l.linkId}>
                <strong>{l.username}</strong>
                <button
                  type="button"
                  className="small-button"
                  onClick={() => {
                    if (confirm(`Stop being ${l.username}'s support buddy?`)) void remove({ linkId: l.linkId })
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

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
        Turn this on if you support someone, so you get a notification when they hold their corn, even when the app is
        closed.
      </p>
      {support === 'needs-install' && (
        <p className="small">
          On iPhone, first add this app to your Home Screen: tap <strong>Share</strong> →{' '}
          <strong>Add to Home Screen</strong>, then open it from there and come back here.
        </p>
      )}
      {support === 'unsupported' && <p className="small error">This browser can't receive alerts. Try Safari on iPhone or Chrome on Android.</p>}
      {support === 'supported' && publicKey === null && (
        <p className="small error">Alerts aren't set up on the server yet.</p>
      )}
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

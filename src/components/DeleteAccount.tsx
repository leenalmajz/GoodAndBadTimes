import { useAuthActions } from '@convex-dev/auth/react'
import { useMutation } from 'convex/react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../../convex/_generated/api'
import { forgetKeys } from '../lib/lockStore'
import { currentSubscription } from '../lib/push'
import { useLock } from '../lib/useLock'

/** "Delete my account": says what goes, and asks for the username to confirm. */
export function DeleteAccount({ username }: { username: string }) {
  const deleteMine = useMutation(api.account.deleteMine)
  const { signOut } = useAuthActions()
  const { publicKeys } = useLock()
  const [asking, setAsking] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const matches = typed.trim().toLowerCase() === username.toLowerCase()

  const close = () => {
    setAsking(false)
    setTyped('')
    setError(null)
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await deleteMine({ username: typed })
      if (!result.ok) {
        setError("That's not your username.")
        setBusy(false)
        return
      }
    } catch {
      setError("Couldn't delete your account. Check your connection and try again.")
      setBusy(false)
      return
    }
    // The account is gone: clean up this device too, whatever fails along the way.
    await currentSubscription()
      .then((s) => s?.unsubscribe())
      .catch(() => {})
    await forgetKeys(publicKeys).catch(() => {})
    await signOut().catch(() => {})
    localStorage.clear()
    window.location.replace('/')
  }

  return (
    <>
      <button type="button" className="link-button delete-link" onClick={() => setAsking(true)}>
        Delete my account
      </button>
      {asking &&
        createPortal(
          <div className="prompt-backdrop" role="dialog" aria-modal="true" aria-label="Delete my account">
            <form
              className="prompt-sheet"
              onSubmit={(e) => {
                e.preventDefault()
                if (matches && !busy) void remove()
              }}
            >
              <h2>Delete your account?</h2>
              <p className="muted">This can't be undone. These are deleted for good:</p>
              <ul className="prompt-list">
                <li>💜 your check-ins, journal, goals and Corn Path</li>
                <li>💌 everything your buddies sent you, also vouchers you haven't used</li>
                <li>👥 your buddy connections, username and passkey</li>
              </ul>
              <p className="muted small">
                What you sent stays with your buddies, without your name. Funny videos you shared stay in the feed.
              </p>
              <label className="field">
                <span>
                  Type <strong>{username}</strong> to confirm
                </span>
                <input
                  type="text"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              {error && (
                <p role="alert" className="error small">
                  {error}
                </p>
              )}
              <button type="submit" className="primary danger" disabled={!matches || busy}>
                {busy ? 'Deleting…' : 'Delete my account'}
              </button>
              <button type="button" className="secondary" disabled={busy} onClick={close}>
                Keep my account
              </button>
            </form>
          </div>,
          document.body,
        )}
    </>
  )
}

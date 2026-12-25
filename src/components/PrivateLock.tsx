import { useState } from 'react'
import { createPortal } from 'react-dom'
import { cleanCode, newCode } from '../lib/seal'
import { useLock } from '../lib/useLock'
import { useNothingOpen } from '../lib/useNothingOpen'

/** Save the code somewhere: the phone's share menu, or the clipboard. */
function CodeCard({ code }: { code: string }) {
  const [note, setNote] = useState('')
  const canShare = typeof navigator.share === 'function'
  const copy = () =>
    navigator.clipboard.writeText(code).then(
      () => setNote('Copied. Paste it somewhere safe.'),
      () => setNote('Couldn’t copy it. Please write it down.'),
    )
  return (
    <div className="lock-code">
      <p className="lock-code-letters" aria-label={`Your code: ${code.replaceAll('-', ', ')}`}>
        {code.split('-').map((part, i) => (
          <span key={i}>{part}</span>
        ))}
      </p>
      <div className="lock-code-actions">
        <button type="button" className="small-button" onClick={() => void copy()}>
          Copy
        </button>
        {canShare && (
          <button
            type="button"
            className="small-button"
            // Closing the share menu isn't an error.
            onClick={() => void navigator.share({ text: `My Purple Corn code: ${code}` }).catch(() => {})}
          >
            Save to…
          </button>
        )}
      </div>
      {note && (
        <p className="muted small" role="status">
          {note}
        </p>
      )}
    </div>
  )
}

/** Turning on the private lock: what it does, then the code, kept safe before anything gets locked. */
export function LockSetup({ again = false, onClose }: { again?: boolean; onClose: () => void }) {
  const lock = useLock()
  const [code] = useState(newCode)
  const [step, setStep] = useState<'about' | 'code' | 'done'>('about')
  const [keptIt, setKeptIt] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  const turnOn = async () => {
    setBusy(true)
    setError(false)
    try {
      await lock.turnOn(code)
      setStep('done')
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return createPortal(
    <div className="prompt-backdrop" role="dialog" aria-modal="true" aria-label="Private lock">
      <section className="prompt-sheet">
        <div className="prompt-icon" aria-hidden="true">
          {step === 'done' ? '💜' : '🔒'}
        </div>
        {step === 'about' && (
          <>
            <h2>{again ? 'Start again with a new code' : 'Lock your private things'}</h2>
            {again && (
              <p className="muted">
                What you locked with your old code stays locked. If you find that code later, you can still enter it.
              </p>
            )}
            <p className="muted">
              Your journal, your notes, and the voice messages and postcards you get are locked on the phone before they’re saved. Only
              you can open them, not even the person who runs Purple Corn.
            </p>
            <p className="muted">
              You’ll get a code for opening them on a new phone. If you lose both the code and your phone, nobody can bring
              them back.
            </p>
            <button type="button" className="primary" onClick={() => setStep('code')}>
              Show my code
            </button>
            <button type="button" className="link-button" onClick={onClose}>
              Not now
            </button>
          </>
        )}
        {step === 'code' && (
          <>
            <h2>Keep this code safe</h2>
            <p className="muted">Write it down, or save it in your notes or password app.</p>
            <CodeCard code={code} />
            <label className="toggle-row lock-kept">
              <input type="checkbox" checked={keptIt} onChange={(e) => setKeptIt(e.target.checked)} />
              <span>I’ve saved my code</span>
            </label>
            {error && (
              <p className="error small" role="alert">
                Couldn’t turn it on. Check your connection and try again.
              </p>
            )}
            <button type="button" className="primary" disabled={!keptIt || busy} onClick={() => void turnOn()}>
              {busy ? 'Locking…' : 'Turn on the lock'}
            </button>
            <button type="button" className="link-button" disabled={busy} onClick={onClose}>
              Not now
            </button>
          </>
        )}
        {step === 'done' && (
          <>
            <h2>Your lock is on</h2>
            <p className="muted">
              Everything new is locked from now on. This phone opens it by itself. You can see your code again under Buddies.
            </p>
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </>
        )}
      </section>
    </div>,
    document.body,
  )
}

/** The lock is on, but this phone doesn't have the key yet: enter the code once. */
export function UnlockForm() {
  const lock = useLock()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [startAgain, setStartAgain] = useState(false)

  return (
    <section className="card lock-card">
      <h2>🔒 Enter your code</h2>
      <p className="muted small">
        Your private things are locked. Type your code once to open them on this phone. On your other phone, it’s under
        Buddies.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const code = cleanCode(typed)
          if (!code) return setError('That code isn’t complete. It has 6 groups of 4.')
          setBusy(true)
          setError('')
          try {
            if (!(await lock.unlock(code.match(/.{4}/g)!.join('-')))) setError('That code doesn’t fit. Check it letter by letter.')
          } catch {
            setError('This phone couldn’t save the key. Is it in private mode?')
          } finally {
            setBusy(false)
          }
        }}
      >
        <input
          type="text"
          className="lock-input"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
          aria-label="Your code"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy || !typed.trim()}>
          {busy ? 'Opening…' : 'Open'}
        </button>
      </form>
      <button type="button" className="link-button" onClick={() => setStartAgain(true)}>
        I lost my code
      </button>
      {startAgain && <LockSetup again onClose={() => setStartAgain(false)} />}
    </section>
  )
}

/** Shown where something locked would be, when this phone can't open it. */
export function LockedNote() {
  return <p className="locked-note muted">🔒 Locked. Enter your code under Buddies to open it.</p>
}

/** Under Buddies: whether the lock is on, and the code. */
export function PrivacyCard() {
  const lock = useLock()
  const [setup, setSetup] = useState(false)
  const [showCode, setShowCode] = useState(false)
  if (lock.state === 'closed') return <UnlockForm />
  return (
    <section className="card">
      <h2>Privacy</h2>
      {lock.state === 'open' && lock.code ? (
        <>
          <p className="muted small">
            🔒 Your lock is on. Only you can open new journal pages, notes, and the voice messages and postcards you get.
          </p>
          {showCode && <CodeCard code={lock.code} />}
          <button type="button" className="secondary" aria-expanded={showCode} onClick={() => setShowCode(!showCode)}>
            {showCode ? 'Hide my code' : 'Show my code'}
          </button>
        </>
      ) : (
        <>
          <p className="muted small">Lock your journal, and the voice messages and postcards you get, so only you can open them.</p>
          <button type="button" className="secondary" disabled={lock.state === 'loading'} onClick={() => setSetup(true)}>
            Turn on my lock
          </button>
        </>
      )}
      {/* Outside the branches, so its last screen stays when the lock goes on. */}
      {setup && <LockSetup onClose={() => setSetup(false)} />}
    </section>
  )
}

const ASKED_KEY = 'pc-lock-snoozed'
const ASK_AGAIN_MS = 7 * 24 * 60 * 60 * 1000

/** Offers the lock on Home, at most once a week until it's on. Waits for other pop-ups. */
export function LockOffer({ active }: { active: boolean }) {
  const { state } = useLock()
  const [due] = useState(() => Number(localStorage.getItem(ASKED_KEY) ?? 0) < Date.now())
  const [shown, setShown] = useState(false)
  const [closed, setClosed] = useState(false)
  const clear = useNothingOpen(active && due && state === 'off' && !shown, 4000)
  if (clear && !shown) setShown(true)
  if (!shown || closed) return null
  return (
    <LockSetup
      onClose={() => {
        localStorage.setItem(ASKED_KEY, String(Date.now() + ASK_AGAIN_MS))
        setClosed(true)
      }}
    />
  )
}

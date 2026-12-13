import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from '../../convex/_generated/api'
import { installState, promptInstall, subscribeInstall } from '../lib/install'
import { pushSupport, subscribeDevice } from '../lib/push'
import { CornIcon } from './CornIcon'

const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000
const INSTALL_KEY = 'pc-install-snoozed'
const NOTIFY_KEY = 'pc-notify-snoozed'

const snoozed = (key: string) => Number(localStorage.getItem(key) ?? 0) > Date.now()
const snooze = (key: string) => localStorage.setItem(key, String(Date.now() + SNOOZE_MS))

/**
 * One gentle pop-up at a time: first "install the app" when it's open in a browser,
 * then "turn on notifications" once this device can receive them.
 */
export function AppPrompts() {
  const install = useSyncExternalStore(subscribeInstall, installState)
  const publicKey = useQuery(api.pushStore.publicKey)
  const subscribe = useMutation(api.pushStore.subscribe)
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState<'install' | 'notify' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Let the app settle for a moment before asking anything.
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 1500)
    return () => window.clearTimeout(id)
  }, [])

  if (!ready) return null

  const wantsInstall = (install === 'prompt' || install === 'ios') && !snoozed(INSTALL_KEY) && hidden !== 'install'
  const wantsNotify =
    !wantsInstall &&
    pushSupport() === 'supported' &&
    Notification.permission === 'default' &&
    typeof publicKey === 'string' &&
    !snoozed(NOTIFY_KEY) &&
    hidden !== 'notify'

  if (wantsInstall) {
    const later = () => {
      snooze(INSTALL_KEY)
      setHidden('install')
    }
    return (
      <div className="prompt-backdrop" role="dialog" aria-label="Install Purple Corn">
        <section className="prompt-sheet">
          <div className="prompt-icon" aria-hidden="true">
            <CornIcon size={44} />
          </div>
          <h2>Add Purple Corn to your home screen</h2>
          <p className="muted">
            It opens full screen like a normal app, works offline, and can send you notifications when a buddy reaches out.
          </p>
          {install === 'prompt' ? (
            <button
              type="button"
              className="primary"
              onClick={async () => {
                if (!(await promptInstall())) later()
              }}
            >
              Install app
            </button>
          ) : (
            <ol className="prompt-steps">
              <li>
                Tap the Share button{' '}
                <svg className="ios-share" viewBox="0 0 24 24" aria-label="Share">
                  <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
                </svg>{' '}
                in Safari’s toolbar
              </li>
              <li>
                Scroll down and choose <strong>Add to Home Screen</strong>
              </li>
              <li>
                Open Purple Corn from your home screen <CornIcon size={18} />
              </li>
            </ol>
          )}
          <button type="button" className="link-button" onClick={later}>
            Not now
          </button>
        </section>
      </div>
    )
  }

  if (wantsNotify && publicKey) {
    const later = () => {
      snooze(NOTIFY_KEY)
      setHidden('notify')
    }
    return (
      <div className="prompt-backdrop" role="dialog" aria-label="Turn on notifications">
        <section className="prompt-sheet">
          <div className="prompt-icon bell" aria-hidden="true">
            🔔
          </div>
          <h2>Turn on notifications?</h2>
          <p className="muted">So you know right away when:</p>
          <ul className="prompt-list">
            <li>🌽 someone you support holds their corn</li>
            <li>🫂 a buddy sends you a hug</li>
            <li>💌 🎁 a postcard, voice message or gift arrives</li>
          </ul>
          <p className="muted small">Only from your buddies. You can turn them off any time under Buddies.</p>
          {error && <p className="error small">{error}</p>}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              try {
                await subscribe(await subscribeDevice(publicKey))
                setHidden('notify')
              } catch (err) {
                if (err instanceof Error && err.message === 'PERMISSION_DENIED') {
                  // They said no in the system dialog: don't ask again.
                  setHidden('notify')
                } else setError('Couldn’t turn on notifications. You can try again under Buddies.')
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Turning on…' : 'Turn on notifications'}
          </button>
          <button type="button" className="link-button" onClick={later}>
            Not now
          </button>
        </section>
      </div>
    )
  }

  return null
}

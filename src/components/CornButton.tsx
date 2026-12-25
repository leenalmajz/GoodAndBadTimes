import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { CornIcon } from './CornIcon'

const HOLD_MS = 1500
/** Without a connection the alert waits instead of failing: say so after this long. */
const SLOW_MS = 6000

type Sheet = null | 'hint' | 'no-buddy' | 'sent' | 'error' | 'waiting'

/**
 * The SOS corn. Hold it for 1.5 s to alert your support buddies.
 * A short tap only shows a hint, so it can't go off by accident.
 */
export function CornButton({ onOpenBuddies }: { onOpenBuddies: () => void }) {
  const trigger = useMutation(api.sos.trigger)
  const [holding, setHolding] = useState(false)
  const [sending, setSending] = useState(false)
  const [sheet, setSheet] = useState<Sheet>(null)
  const timer = useRef<number | null>(null)
  const fired = useRef(false)

  const fire = async () => {
    fired.current = true
    setHolding(false)
    setSending(true)
    navigator.vibrate?.([80, 60, 160])
    const slow = window.setTimeout(() => setSheet('waiting'), SLOW_MS)
    try {
      const result = await trigger()
      setSheet(result.status === 'NO_BUDDY' ? 'no-buddy' : 'sent')
    } catch {
      setSheet('error')
    } finally {
      window.clearTimeout(slow)
      setSending(false)
    }
  }

  const start = () => {
    if (sending) return
    fired.current = false
    setHolding(true)
    navigator.vibrate?.(30)
    timer.current = window.setTimeout(() => void fire(), HOLD_MS)
  }

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    if (holding && !fired.current) setSheet('hint')
    setHolding(false)
  }

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  return (
    <>
      <button
        type="button"
        className={`corn-button${holding ? ' holding' : ''}${sending ? ' sending' : ''}`}
        aria-label="Emergency: hold to alert your support buddy"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          start()
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
            e.preventDefault()
            start()
          }
        }}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') stop()
        }}
      >
        <svg className="corn-ring" viewBox="0 0 52 52" aria-hidden="true">
          <circle cx="26" cy="26" r="24" />
        </svg>
        <CornIcon size={40} />
      </button>
      {sheet && (
        <SosSheet
          kind={sheet}
          onClose={() => setSheet(null)}
          onOpenBuddies={() => {
            setSheet(null)
            onOpenBuddies()
          }}
        />
      )}
    </>
  )
}

function SosSheet({
  kind,
  onClose,
  onOpenBuddies,
}: {
  kind: Exclude<Sheet, null>
  onClose: () => void
  onOpenBuddies: () => void
}) {
  const mine = useQuery(api.sos.mine)
  const end = useMutation(api.sos.end)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {kind === 'hint' && (
          <>
            <div className="sheet-icon">
              <CornIcon size={56} />
            </div>
            <h2>Hold the corn to get help</h2>
            <p className="muted">
              Press and hold for a second and a half. It alerts your support buddy and lets them see your recent check-ins for 4
              hours.
            </p>
            <button type="button" className="secondary" onClick={onClose}>
              Got it
            </button>
          </>
        )}

        {kind === 'no-buddy' && (
          <>
            <h2>No one is in your emergency corn yet</h2>
            <p className="muted">
              Open Buddies, tap someone you trust and turn on Emergency Purple Corn, so the corn can reach them.
            </p>
            <CrisisLink />
            <button type="button" className="primary" onClick={onOpenBuddies}>
              Open Buddies
            </button>
          </>
        )}

        {kind === 'waiting' && (
          <>
            <h2 role="alert">Your alert hasn't gone out yet</h2>
            <p>
              There seems to be no connection. It will be sent as soon as there is one, if you keep the app open. Don't
              wait for it: call your buddy directly if you can.
            </p>
            <CrisisLink />
            <button type="button" className="secondary" onClick={onClose}>
              Close
            </button>
          </>
        )}

        {kind === 'error' && (
          <>
            <h2>The alert didn't go through</h2>
            <p>Check your internet connection and hold the corn again. If you can, call your buddy directly.</p>
            <CrisisLink />
            <button type="button" className="secondary" onClick={onClose}>
              Close
            </button>
          </>
        )}

        {kind === 'sent' && (
          <>
            <div className="sheet-icon">
              <CornIcon size={56} />
            </div>
            <h2>{mine?.acknowledgedByName ? `${mine.acknowledgedByName} is on it 💜` : 'Alert sent'}</h2>
            <DeliveryStatus mine={mine} />
            <p className="muted small">
              Your buddies can see your recent check-ins until{' '}
              {mine ? new Date(mine.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '…'}.
            </p>
            <p>While you wait: breathe in for 4, hold for 4, out for 6. Put your feet flat on the floor.</p>
            <CrisisLink />
            <button type="button" className="secondary" onClick={onClose}>
              Close
            </button>
            {mine && (
              <button
                type="button"
                className="link-button block-center"
                onClick={() => {
                  void end()
                  onClose()
                }}
              >
                I'm okay now, end the alert
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function DeliveryStatus({ mine }: { mine: FunctionReturnType<typeof api.sos.mine> | undefined }) {
  if (mine === undefined) return null
  if (mine === null) return <p className="muted">The alert has ended.</p>
  const d = mine.delivery
  if (!d || d.at < mine.lastSentAt) return <p className="muted">Sending to your buddy's phone…</p>
  if (d.error) return <p className="error">{d.error} Call your buddy directly.</p>
  return (
    <>
      {d.devicesNotified > 0 ? (
        <p>A notification went to {d.devicesNotified === 1 ? 'their phone' : `${d.devicesNotified} devices`}.</p>
      ) : (
        <p className="error">No phone could be notified. Please call or text your buddy.</p>
      )}
      {d.buddiesWithoutDevices.length > 0 && (
        <p className="muted small">
          {d.buddiesWithoutDevices.join(', ')} {d.buddiesWithoutDevices.length === 1 ? "hasn't" : "haven't"} turned on alerts yet.
          They'll see it when they open the app.
        </p>
      )}
    </>
  )
}

function CrisisLink() {
  return (
    <a className="crisis-link" href="https://findahelpline.com" target="_blank" rel="noreferrer">
      In danger? Find a crisis line near you →
    </a>
  )
}

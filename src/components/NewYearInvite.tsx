import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { NEW_YEAR, newYearOn } from '../../convex/newYearEvent'
import { tzOffset } from '../lib/tzOffset'
import { useNow } from '../lib/useNow'
import { useNothingOpen } from '../lib/useNothingOpen'

export type NewYearKind = 'postcard' | 'gift' | 'both'

/**
 * After a check-in, once a day until January 5: "Send your buddy a postcard for 2027". Waits for other pop-ups.
 * `asked`: opened from the notification, so it shows without a check-in.
 */
export function NewYearInvite({
  active,
  asked,
  onPick,
  onOpenBuddies,
  onClose,
}: {
  active: boolean
  asked: boolean
  onPick: (kind: NewYearKind) => void
  onOpenBuddies: () => void
  onClose: () => void
}) {
  const offset = tzOffset()
  const now = useNow()
  const invitation = useQuery(api.newYear.invitation, active ? { tzOffset: offset, asked } : 'skip')
  const markInvited = useMutation(api.newYear.markInvited)
  const decline = useMutation(api.newYear.decline)
  const [failed, setFailed] = useState(false)
  // Kept while it's on screen: once marked as shown, the server says there's nothing to show.
  const [shown, setShown] = useState<{ hasBuddy: boolean } | null>(null)
  const clear = useNothingOpen(active && !!invitation && shown === null)

  if (clear && invitation && !shown && newYearOn(now, offset)) setShown(invitation)
  useEffect(() => {
    if (shown) void markInvited({ tzOffset: offset }).catch(() => {})
  }, [shown, offset, markInvited])

  if (!active || !shown) return null

  const close = () => {
    setShown(null)
    onClose()
  }
  const pick = (kind: NewYearKind) => {
    close()
    onPick(kind)
  }

  return (
    <div className="prompt-backdrop" role="dialog" aria-label={`New Year ${NEW_YEAR.year}`}>
      <section className="prompt-sheet">
        <div className="prompt-icon" aria-hidden="true">
          🎆
        </div>
        <h2>Send your buddy a postcard for {NEW_YEAR.year} 🎆</h2>
        {shown.hasBuddy ? (
          <>
            <p className="muted">They can open it right away. Add a little gift too, if you like.</p>
            <button type="button" className="primary" onClick={() => pick('postcard')}>
              💌 Postcard
            </button>
            <button type="button" className="secondary" onClick={() => pick('gift')}>
              🎁 Gift
            </button>
            <button type="button" className="secondary" onClick={() => pick('both')}>
              💌🎁 Postcard + gift
            </button>
          </>
        ) : (
          <>
            <p className="muted">Add a buddy first, then you can send them one.</p>
            <button
              type="button"
              className="primary"
              onClick={() => {
                close()
                onOpenBuddies()
              }}
            >
              Add a buddy
            </button>
          </>
        )}
        <button type="button" className="link-button" onClick={close}>
          Not now
        </button>
        <button
          type="button"
          className="link-button quiet-link"
          onClick={() => {
            setFailed(false)
            decline().then(close, () => setFailed(true))
          }}
        >
          I don’t want to, stop reminding me
        </button>
        {failed && (
          <p className="error small" role="alert">
            Couldn’t save that. Check your connection and try again.
          </p>
        )}
      </section>
    </div>
  )
}

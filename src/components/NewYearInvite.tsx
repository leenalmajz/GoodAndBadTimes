import { useMutation, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import { NEW_YEAR, newYearOn } from '../../convex/newYearEvent'
import { tzOffset } from '../lib/tzOffset'
import { useNow } from '../lib/useNow'
import { useNothingOpen } from '../lib/useNothingOpen'

export type NewYearKind = 'postcard' | 'gift' | 'both'

/** After a check-in, once a day until January 5: "Send your buddy a postcard for 2027". Waits for other pop-ups. */
export function NewYearInvite({
  active,
  onPick,
  onOpenBuddies,
  onClose,
}: {
  active: boolean
  onPick: (kind: NewYearKind) => void
  onOpenBuddies: () => void
  onClose: () => void
}) {
  const offset = tzOffset()
  const now = useNow()
  const invitation = useQuery(api.newYear.invitation, active ? { tzOffset: offset } : 'skip')
  const markInvited = useMutation(api.newYear.markInvited)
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
      </section>
    </div>
  )
}

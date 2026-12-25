import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { type ReactNode, useEffect, useState } from 'react'
import { api } from '../../../convex/_generated/api'
import type { Id } from '../../../convex/_generated/dataModel'
import { errorText } from '../../lib/errorText'
import { CharacterPortrait } from '../Characters'

export type Table = NonNullable<FunctionReturnType<typeof api.study.mine>>

/** A panel from the bottom of the study room. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="study-sheet-backdrop" onClick={onClose}>
      <div className="study-sheet" role="dialog" aria-modal="true" aria-labelledby="study-sheet-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="study-sheet-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** Inviting a buddy to my table, or who's there and leaving it. */
export function TogetherSheet({
  table,
  onInvite,
  onLeave,
  onClose,
}: {
  table: Table | null
  onInvite: (toId: Id<'users'>) => Promise<unknown>
  onLeave: () => void
  onClose: () => void
}) {
  const contacts = useQuery(api.postcards.contacts)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const ask = (toId: Id<'users'>) => {
    setBusy(true)
    setError('')
    onInvite(toId)
      .then(onClose)
      .catch((e: unknown) => setError(errorText(e)))
      .finally(() => setBusy(false))
  }

  if (table) {
    return (
      <Sheet title={table.together ? `You're here with ${table.buddy.username}` : `Waiting for ${table.buddy.username}`} onClose={onClose}>
        <p className="muted study-sheet-text">
          {table.together
            ? 'You share one timer: either of you can start, pause or reset it.'
            : 'They got your invitation. You can already start, and they join the timer where it is.'}
        </p>
        <button type="button" className="primary" onClick={onClose}>
          Keep going
        </button>
        <button type="button" className="secondary" onClick={onLeave}>
          {table.together ? 'Leave the table' : 'Take back the invitation'}
        </button>
      </Sheet>
    )
  }
  return (
    <Sheet title="Focus together" onClose={onClose}>
      <p className="muted study-sheet-text">Your buddy gets a notification, sits across from you and shares your timer.</p>
      {contacts?.length === 0 && <p className="study-sheet-text">Add a buddy first, under Buddies.</p>}
      {contacts && contacts.length > 0 && (
        <ul className="study-buddies">
          {contacts.map((c) => (
            <li key={c.userId}>
              <CharacterPortrait character={c.character} size={44} />
              <span>{c.username}</span>
              <button type="button" className="primary" disabled={busy} onClick={() => ask(c.userId)}>
                Invite
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="error small">{error}</p>}
      <button type="button" className="secondary" onClick={onClose}>
        Close
      </button>
    </Sheet>
  )
}

/** Full screen, anywhere in the app: a buddy would like to focus with me. */
export function StudyInvite({ active, onJoin }: { active: boolean; onJoin: () => void }) {
  const invitation = useQuery(api.study.invitation)
  const answer = useMutation(api.study.answer)
  const [closed, setClosed] = useState<Id<'studyTables'> | null>(null)
  const [late, setLate] = useState(false)
  // Stop offering it once it's over, also when the app was left open.
  const [over, setOver] = useState<Id<'studyTables'> | null>(null)
  const id = invitation?._id
  const until = invitation?.until
  useEffect(() => {
    if (!id || !until) return
    const timer = window.setTimeout(() => setOver(id), Math.max(0, until - Date.now()))
    return () => window.clearTimeout(timer)
  }, [id, until])

  if (late) {
    return (
      <div className="gift-overlay" role="dialog" aria-label="Invitation over">
        <p className="gift-overlay-title">That invitation is over.</p>
        <div className="gift-overlay-actions">
          <button type="button" className="secondary" onClick={() => setLate(false)}>
            Okay
          </button>
        </div>
      </div>
    )
  }
  if (!active || !invitation || closed === invitation._id || over === invitation._id) return null

  const reply = (join: boolean) => {
    setClosed(invitation._id)
    answer({ tableId: invitation._id, join })
      .then((ok) => {
        if (!join) return
        if (ok) onJoin()
        else setLate(true)
      })
      .catch(() => join && setLate(true))
  }

  return (
    <div className="gift-overlay" role="dialog" aria-label={`${invitation.from} would like to focus with you`}>
      <CharacterPortrait character={invitation.character} size={150} />
      <p className="gift-overlay-title">{invitation.from} would like to focus with you</p>
      <p className="wake-note">There's a seat for you in the {invitation.room === 'cafe' ? 'café' : 'library'}.</p>
      <div className="gift-overlay-actions">
        <button type="button" className="primary" onClick={() => reply(true)}>
          Sit down
        </button>
        <button type="button" className="secondary" onClick={() => reply(false)}>
          Not now
        </button>
      </div>
    </div>
  )
}

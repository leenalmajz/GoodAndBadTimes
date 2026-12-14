import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { HugScene } from './HugScene'

type Hug = FunctionReturnType<typeof api.hugs.unseen>[number]

/** Full-screen "X sends you a hug" the next time the app opens. One hug at a time, oldest first. */
export function HugReveal({ hugs }: { hugs: Hug[] }) {
  const markSeen = useMutation(api.hugs.markSeen)
  const send = useMutation(api.hugs.send)
  const me = useQuery(api.users.me)
  // Hide a hug right away on tap, without waiting for the server.
  const [done, setDone] = useState<Id<'hugs'>[]>([])
  const [huggedBack, setHuggedBack] = useState<Id<'hugs'> | null>(null)

  const waiting = hugs.filter((h) => !done.includes(h._id))
  const hug = waiting[0]
  if (!hug) return null
  const more = waiting.length - 1

  const finish = () => {
    setDone((d) => [...d, hug._id])
    setHuggedBack(null)
    void markSeen({ hugId: hug._id }).catch(() => {})
  }

  const hugBack = () => {
    navigator.vibrate?.([40, 60, 120])
    setHuggedBack(hug._id)
    void send({ toId: hug.fromId }).catch(() => {})
    window.setTimeout(finish, 1800)
  }

  return (
    <div className="gift-overlay hug-overlay" role="dialog" aria-label={`${hug.fromName} sends you a hug`}>
      <p className="gift-overlay-title hug-title">
        <strong>{hug.fromName}</strong> sends you a hug
      </p>
      {/* Key on the hug so the animation replays for each one. */}
      <HugScene key={hug._id} size={260} from={hug.fromCharacter} to={me?.character} />
      {hug.note && <p className="hug-note">“{hug.note}”</p>}
      <div className="gift-overlay-actions">
        {huggedBack === hug._id ? (
          <p className="hug-sent-back center-text">Hug sent back to {hug.fromName} 💜</p>
        ) : (
          <>
            <button type="button" className="primary" onClick={hugBack}>
              Hug back 🫂
            </button>
            <button type="button" className="secondary" onClick={finish}>
              {more > 0 ? `Thank you 💜 (${more} more)` : 'Thank you 💜'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

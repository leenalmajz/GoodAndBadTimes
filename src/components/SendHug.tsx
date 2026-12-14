import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { HugScene } from './HugScene'

const MESSAGES = ['Thinking of you', 'You’re not alone', 'I’m proud of you', 'Holding you close', 'This will pass', 'I’m here']
const MAX_NOTE = 140

export function SendHug({ onBack, onOpenBuddies }: { onBack: () => void; onOpenBuddies: () => void }) {
  const contacts = useQuery(api.postcards.contacts)
  const me = useQuery(api.users.me)
  const sentHugs = useQuery(api.hugs.sent)
  const send = useMutation(api.hugs.send)
  const [chosenTo, setChosenTo] = useState<Id<'users'> | ''>('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)

  if (contacts === undefined) return <main className="screen center muted">Loading…</main>

  if (contacts.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card center-text">
          <p className="hug-empty-emoji" aria-hidden="true">
            🫂
          </p>
          <h1>Virtual hug</h1>
          <p className="muted">Hugs go to your buddies. Add a buddy first, or ask someone to add you.</p>
          <button type="button" className="primary" onClick={onOpenBuddies}>
            Go to Buddies
          </button>
        </section>
      </main>
    )
  }

  if (sentTo) {
    return (
      <main className="screen checkin">
        <section className="card center-text hug-sent">
          <HugScene size={220} from={me?.character} to={contacts.find((c) => c.username === sentTo)?.character} />
          <h1>Hug sent</h1>
          <p className="muted">{sentTo} will feel it the next time they open Purple Corn 💜</p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSentTo(null)
              setNote('')
            }}
          >
            Send another
          </button>
          <button type="button" className="link-button" onClick={onBack}>
            Done
          </button>
        </section>
      </main>
    )
  }

  const toId = chosenTo || (contacts.length === 1 ? contacts[0].userId : '')
  const toName = contacts.find((c) => c.userId === toId)?.username ?? ''

  const submit = async () => {
    if (!toId || busy) return
    setBusy(true)
    setError('')
    try {
      await send({ toId, note: note.trim() || undefined })
      navigator.vibrate?.([40, 60, 120])
      setSentTo(toName)
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^.*Uncaught Error: /, '').split('\n')[0] : 'Could not send the hug')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Virtual hug</h1>
        <p className="muted">They’ll get a notification, and see your hug the next time they open the app.</p>
      </section>

      <div className="hug-preview" aria-hidden="true">
        <HugScene size={200} from={me?.character} to={contacts.find((c) => c.userId === toId)?.character} />
      </div>

      {contacts.length > 1 && (
        <div className="field">
          Who needs a hug?
          <div className="chips">
            {contacts.map((c) => (
              <button
                key={c.userId}
                type="button"
                className="chip"
                aria-pressed={toId === c.userId}
                onClick={() => setChosenTo(c.userId)}
              >
                {c.username}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        Add a few words (optional)
        <div className="chips">
          {MESSAGES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={note === m} onClick={() => setNote(note === m ? '' : m)}>
              {m}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={note}
          maxLength={MAX_NOTE}
          placeholder="Or write your own"
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {error && <p className="error">{error}</p>}
      <button type="button" className="primary" disabled={!toId || busy} onClick={() => void submit()}>
        {busy ? 'Sending…' : toName ? `Send ${toName} a hug 🫂` : 'Pick who to hug'}
      </button>

      {sentHugs && sentHugs.length > 0 && (
        <section className="hug-history">
          <h2 className="chip-group-title">Recent hugs</h2>
          <ul>
            {sentHugs.map((h) => (
              <li key={h._id}>
                <span>To {h.toName}</span>
                <span className="muted">{h.felt ? 'Felt 💜' : 'On its way'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

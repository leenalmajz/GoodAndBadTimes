import { useMutation } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { CharacterLineup } from './CharacterLineup'

/** First time in the app: pick the character that will be you in check-ins, hugs and songs. */
export function ChooseCharacter() {
  const choose = useMutation(api.users.chooseCharacter)
  const [picked, setPicked] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  return (
    <main className="screen checkin">
      <section className="card center-text">
        <h1>Pick your character</h1>
        <p className="muted">This is you in Purple Corn: on your check-ins, and in the hugs and songs you send.</p>
        <p className="small muted">Tap the one that feels most like you.</p>
        <CharacterLineup picked={picked} onPick={setPicked} />
        {error && <p className="error small">Couldn't save it. Check your connection and try again.</p>}
        <button
          type="button"
          className="primary"
          disabled={picked === null || busy}
          onClick={async () => {
            if (picked === null) return
            setBusy(true)
            setError(false)
            try {
              await choose({ character: picked })
            } catch {
              setError(true)
              setBusy(false)
            }
          }}
        >
          {busy ? 'Saving…' : "That's me"}
        </button>
      </section>
    </main>
  )
}

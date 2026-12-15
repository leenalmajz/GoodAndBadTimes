import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { SHOP } from '../../convex/boardSquares'
import { CharacterPortrait } from './Characters'
import { KernelCount } from './Kernel'

function errorText(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  return message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? 'Something went wrong. Try again.'
}

/** The corn store: outfits for your character, bought with purple corn kernels. */
export function Shop({ onBack }: { onBack: () => void }) {
  const shop = useQuery(api.kernels.shop)
  const buy = useMutation(api.kernels.buy)
  const wear = useMutation(api.board.wear)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // The outfit tapped without enough kernels: it says so under it.
  const [tooFew, setTooFew] = useState<string | null>(null)

  const run = (action: () => Promise<unknown>) => {
    setError('')
    setTooFew(null)
    setBusy(true)
    action()
      .catch((e: unknown) => setError(errorText(e)))
      .finally(() => setBusy(false))
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section className="shop-head">
        <div>
          <h1>Corn store</h1>
          <p className="muted">Outfits for your character, paid in purple corn kernels.</p>
        </div>
        {shop && (
          <span className="shop-balance">
            <KernelCount count={shop.kernels} size={22} />
          </span>
        )}
      </section>

      {error && <p className="error">{error}</p>}

      {shop === undefined || shop === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <div className="shop-grid">
          {SHOP.map((item) => {
            const owned = shop.owned.includes(item.id)
            const wearing = shop.wearing === item.id
            const short = item.price - shop.kernels
            return (
              <div key={item.id} className={`card shop-item${wearing ? ' wearing' : ''}`}>
                <CharacterPortrait character={shop.character} accessory={item.id} size={96} />
                <strong>{item.name}</strong>
                {owned ? (
                  <button
                    type="button"
                    className={wearing ? 'secondary' : 'primary'}
                    disabled={busy}
                    onClick={() => run(() => wear({ accessory: wearing ? null : item.id }))}
                  >
                    {wearing ? 'Take off' : 'Wear'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary shop-buy"
                    disabled={busy}
                    onClick={() => (short > 0 ? setTooFew(item.id) : run(() => buy({ id: item.id })))}
                  >
                    <KernelCount count={item.price} size={16} />
                  </button>
                )}
                {tooFew === item.id && !owned && (
                  <p className="shop-too-few" role="status">
                    Not enough kernels
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </main>
  )
}

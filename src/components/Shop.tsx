import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { BONUS_KERNELS, SHOP, WEEKLY_GOAL_KERNELS } from '../../convex/boardSquares'
import { CharacterPortrait } from './Characters'
import { Kernel, KernelCount } from './Kernel'

function errorText(e: unknown) {
  const message = e instanceof Error ? e.message : ''
  return message.match(/Uncaught Error: (.*?)(?:\n|$)/)?.[1] ?? 'Something went wrong. Try again.'
}

/** The corn shop: outfits for your character, bought with purple corn kernels. */
export function Shop({ onBack }: { onBack: () => void }) {
  const shop = useQuery(api.kernels.shop)
  const buy = useMutation(api.kernels.buy)
  const wear = useMutation(api.board.wear)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = (action: () => Promise<unknown>) => {
    setError('')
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
          <h1>Corn shop</h1>
          <p className="muted">Outfits for your character, paid in purple corn kernels.</p>
        </div>
        {shop && (
          <span className="shop-balance">
            <KernelCount count={shop.kernels} size={22} />
          </span>
        )}
      </section>

      <section className="card shop-earn">
        <h2>How to earn kernels</h2>
        <ul>
          <li>
            <Kernel size={14} /> Up to 3 a day: do your goals, wake up on time, check in
          </li>
          <li>
            <Kernel size={14} /> A bag of {BONUS_KERNELS} on every 🎁 square
          </li>
          <li>
            <Kernel size={14} /> {WEEKLY_GOAL_KERNELS} for each weekly goal, including supporting a buddy
          </li>
        </ul>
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
                    disabled={busy || short > 0}
                    onClick={() => run(() => buy({ id: item.id }))}
                  >
                    <KernelCount count={item.price} size={16} />
                    <span>{short > 0 ? `${short} more` : 'Buy'}</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}
    </main>
  )
}

import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { giftShop } from '../../convex/giftShops'
import { GiftBox, OpenVoucherButton, Voucher } from './Voucher'

/** All vouchers I've been given: ready to use first, then used ones. */
export function Gifts({ onBack, onUnwrap }: { onBack: () => void; onUnwrap: () => void }) {
  const gifts = useQuery(api.gifts.inbox)
  const setUsed = useMutation(api.gifts.setUsed)

  if (gifts === undefined) return <main className="screen center muted">Loading…</main>

  const wrapped = gifts.filter((g) => !g.opened)
  const ready = gifts.filter((g) => g.opened && g.usedAt === undefined)
  const used = gifts.filter((g) => g.opened && g.usedAt !== undefined)

  const card = (g: (typeof gifts)[number], isUsed: boolean) => {
    const shop = g.shopId ? giftShop(g.shopId) : undefined
    if (!shop || g.amount === undefined) return null
    return (
      <article key={g._id} className={`gift-item${isUsed ? ' used' : ''}`}>
        <Voucher shop={shop} amount={g.amount} from={g.fromName} note={g.note} used={isUsed} />
        <div className="gift-item-actions">
          {!isUsed && g.fileUrl && g.fileKind && <OpenVoucherButton url={g.fileUrl} kind={g.fileKind} className="secondary" />}
          {isUsed ? (
            <button type="button" className="link-button" onClick={() => void setUsed({ giftId: g._id, used: false })}>
              Not used yet? Undo
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (confirm(`Mark your ${shop.name} voucher as used? ${g.fromName} will get a little thank-you 💜`))
                  void setUsed({ giftId: g._id, used: true })
              }}
            >
              I used it ✓
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <main className="screen checkin gift-screen">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Your gifts</h1>
        <p className="muted">Vouchers your buddies wrapped for you.</p>
      </section>

      {wrapped.length > 0 && (
        <button type="button" className="gift-wrapped-banner" onClick={onUnwrap}>
          <span className="gift-wrapped-box">
            <GiftBox />
          </span>
          <span>
            <strong>
              {wrapped.length} wrapped {wrapped.length === 1 ? 'gift' : 'gifts'}
            </strong>
            <span className="muted small">Tap to unwrap</span>
          </span>
        </button>
      )}

      {ready.length === 0 && wrapped.length === 0 && used.length === 0 && (
        <section className="card center-text">
          <p className="g-big-emoji">🎁</p>
          <p className="muted">No gifts yet. When a buddy sends you a voucher, it arrives here wrapped up.</p>
        </section>
      )}

      {ready.map((g) => card(g, false))}

      {used.length > 0 && (
        <>
          <h2 className="gift-used-title">Used</h2>
          {used.map((g) => card(g, true))}
        </>
      )}
    </main>
  )
}

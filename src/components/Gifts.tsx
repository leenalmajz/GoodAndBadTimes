import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { giftShop } from '../../convex/giftShops'
import { DeleteButton } from './DeleteButton'
import { GiftBox, OpenVoucherButton, Voucher } from './Voucher'

/** All vouchers I've been given: ready to use first, then used ones. */
export function Gifts({ onBack, onUnwrap }: { onBack: () => void; onUnwrap: () => void }) {
  const gifts = useQuery(api.gifts.inbox)
  const setUsed = useMutation(api.gifts.setUsed)
  const remove = useMutation(api.gifts.remove)
  const [cutting, setCutting] = useState<Id<'gifts'> | null>(null)

  if (gifts === undefined) return <main className="screen center muted">Loading…</main>

  const cutGift = cutting ? gifts.find((g) => g._id === cutting) : undefined
  if (cutGift) return <CutVoucher gift={cutGift} onDone={() => setCutting(null)} />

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
          {isUsed ? (
            <>
              {g.fileUrl && g.fileKind && <OpenVoucherButton url={g.fileUrl} kind={g.fileKind} className="secondary" />}
              <button type="button" className="link-button" onClick={() => void setUsed({ giftId: g._id, used: false })}>
                Not used yet? Undo
              </button>
            </>
          ) : (
            <button type="button" className="primary" onClick={() => setCutting(g._id)}>
              ✂️ Use voucher
            </button>
          )}
          <DeleteButton
            what="gift"
            warning={
              isUsed
                ? "The voucher will be gone for good. The person who sent it won't be told."
                : "You haven't used this voucher yet. If you delete it, the voucher is gone for good and can't be brought back."
            }
            onDelete={() => remove({ giftId: g._id })}
          />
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

type Gift = FunctionReturnType<typeof api.gifts.inbox>[number]
const AUTO_CUT_MS = 650

/** Cut the voucher along its perforation to use it. Then it's marked used and shown. */
function CutVoucher({ gift, onDone }: { gift: Gift; onDone: () => void }) {
  const setUsed = useMutation(api.gifts.setUsed)
  const [progress, setProgress] = useState(gift.usedAt !== undefined ? 1 : 0)
  const [auto, setAuto] = useState(false)
  const [done, setDone] = useState(gift.usedAt !== undefined)
  const wrapRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ moved: boolean } | null>(null)
  const shop = gift.shopId ? giftShop(gift.shopId) : undefined
  if (!shop || gift.amount === undefined) return null

  const finish = () => {
    if (done) return
    setProgress(1)
    setDone(true)
    navigator.vibrate?.([20, 40, 70])
    void setUsed({ giftId: gift._id, used: true }).catch(() => {})
  }
  const follow = (clientY: number) => {
    const r = wrapRef.current?.getBoundingClientRect()
    if (!r) return
    const next = Math.min(1, Math.max(0, (clientY - r.top) / r.height))
    if (next <= progress) return
    if (Math.floor(next * 8) > Math.floor(progress * 8)) navigator.vibrate?.(6)
    setProgress(next)
    if (next >= 0.95) finish()
  }

  return (
    <main className="screen checkin gift-screen">
      {!done && (
        <button type="button" className="link-button back" onClick={onDone}>
          ← Back
        </button>
      )}
      <section className="center-text">
        <h1>{done ? 'Enjoy it! 💜' : 'Cut it out to use it ✂️'}</h1>
        <p className="muted">
          {done ? `${gift.fromName} will get a little thank-you.` : 'Drag the scissors down the dotted line, or tap them.'}
        </p>
      </section>

      <div className="cut-wrap" ref={wrapRef} style={{ '--accent': shop.color } as React.CSSProperties}>
        <Voucher shop={shop} amount={gift.amount} from={gift.fromName} note={gift.note} className={done ? 'cut-done' : ''} />
        {!done && (
          <div className={`cut-track${auto ? ' auto' : ''}`}>
            <span className="cut-made" style={{ height: `${progress * 100}%` }} />
            <button
              type="button"
              className={`scissors${progress === 0 ? ' hint' : ''}`}
              style={{ top: `${progress * 100}%` }}
              aria-label="Cut the voucher"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { moved: false }
              }}
              onPointerMove={(e) => {
                if (!drag.current) return
                drag.current.moved = true
                follow(e.clientY)
              }}
              onPointerUp={() => {
                const tapped = drag.current && !drag.current.moved
                drag.current = null
                if (tapped) {
                  setAuto(true)
                  setProgress(1)
                  window.setTimeout(finish, AUTO_CUT_MS)
                }
              }}
              onPointerCancel={() => (drag.current = null)}
            >
              ✂️
            </button>
          </div>
        )}
        {done && (
          <span className="falling-stub" aria-hidden="true">
            <span>{shop.emoji}</span>
          </span>
        )}
      </div>

      {done && (
        <>
          {gift.fileUrl && gift.fileKind && <OpenVoucherButton url={gift.fileUrl} kind={gift.fileKind} />}
          <button type="button" className="secondary" onClick={onDone}>
            Back to my gifts
          </button>
        </>
      )}
    </main>
  )
}

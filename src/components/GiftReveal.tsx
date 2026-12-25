import { useMutation } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { giftShop } from '../../convex/giftShops'
import { GiftBox, OpenVoucherButton, Voucher } from './Voucher'

type Gift = FunctionReturnType<typeof api.gifts.inbox>[number]
const OPEN_MS = 900

/** Full-screen "you got a gift" moment: a wrapped box, then the voucher rising out of it. */
export function GiftReveal({
  gifts,
  hidden,
  onLater,
  onDone,
}: {
  gifts: Gift[]
  hidden: boolean
  onLater: () => void
  /** An unwrapped gift was put away. */
  onDone: () => void
}) {
  const open = useMutation(api.gifts.open)
  const [opening, setOpening] = useState<Id<'gifts'> | null>(null)
  const [revealed, setRevealed] = useState<Id<'gifts'> | null>(null)

  // Oldest wrapped gift first.
  const wrapped = gifts.filter((g) => !g.opened).reverse()
  const shown = revealed ? gifts.find((g) => g._id === revealed) : undefined

  if (revealed && shown?.opened && shown.shopId && shown.amount !== undefined) {
    const shop = giftShop(shown.shopId)
    const more = wrapped.length
    return (
      <div className="gift-overlay" role="dialog" aria-label={`Gift from ${shown.fromName}`}>
        <div className="gift-stage revealed">
          <div className="gift-sparkles" aria-hidden="true">
            <span>✨</span>
            <span>💜</span>
            <span>✨</span>
            <span>⭐</span>
          </div>
          {shop && <Voucher shop={shop} amount={shown.amount} from={shown.fromName} note={shown.note} className="rising" />}
          <GiftBox opening />
        </div>
        <div className="gift-overlay-actions">
          {shown.fileUrl && shown.fileKind && <OpenVoucherButton url={shown.fileUrl} kind={shown.fileKind} />}
          <button type="button" className="secondary" onClick={() => {
              setRevealed(null)
              onDone()
            }}>
            {more > 0 ? `Next gift (${more} more) 🎁` : 'Keep it in my Gifts'}
          </button>
          <p className="muted small center-text">You can find it any time under Get support → Gifts.</p>
        </div>
      </div>
    )
  }

  const next = opening ? gifts.find((g) => g._id === opening) : hidden ? undefined : wrapped[0]
  if (!next) return null

  const unwrap = () => {
    if (opening) return
    navigator.vibrate?.([30, 40, 30])
    setOpening(next._id)
    void open({ giftId: next._id }).catch(() => {})
    window.setTimeout(() => {
      setOpening(null)
      setRevealed(next._id)
    }, OPEN_MS)
  }

  return (
    <div className="gift-overlay" role="dialog" aria-label={`A gift from ${next.fromName}`}>
      <p className="gift-overlay-title">
        <strong>{next.fromName}</strong> sent you something 💜
      </p>
      <button type="button" className="gift-stage" onClick={unwrap} aria-label="Press to open">
        <GiftBox from={next.fromName} opening={opening === next._id} />
      </button>
      <p className="gift-press">{opening ? 'Opening…' : 'Press to open'}</p>
      {!opening && (
        <button type="button" className="link-button gift-later" onClick={onLater}>
          Later
        </button>
      )}
    </div>
  )
}

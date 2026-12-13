import { useState } from 'react'
import type { GiftShop } from '../../convex/giftShops'
import { euros } from '../lib/money'

/** A paper "Gutschein" ticket. */
export function Voucher({
  shop,
  amount,
  from,
  to,
  note,
  used,
  className = '',
}: {
  shop: GiftShop
  amount: number
  from?: string
  to?: string
  note?: string
  used?: boolean
  className?: string
}) {
  return (
    <div className={`voucher ${used ? 'used ' : ''}${className}`} style={{ '--accent': shop.color } as React.CSSProperties}>
      <div className="voucher-card">
        <div className="voucher-stub" aria-hidden="true">
          <span>{shop.emoji}</span>
        </div>
        <div className="voucher-body">
          <p className="voucher-kicker">Gutschein · Voucher</p>
          <p className="voucher-shop">{shop.name}</p>
          <p className="voucher-amount">{euros(amount)}</p>
          {(from || to) && (
            <p className="voucher-people">
              {to && (
                <>
                  for <strong>{to}</strong>
                </>
              )}
              {to && from && ' · '}
              {from && (
                <>
                  from <strong>{from}</strong>
                </>
              )}
            </p>
          )}
          {note && <p className="voucher-note">“{note}”</p>}
        </div>
      </div>
      {used && (
        <span className="voucher-used" aria-label="Used">
          Used
        </span>
      )}
    </div>
  )
}

/** A wrapped present. `opening` lifts the lid. */
export function GiftBox({ from, opening = false }: { from?: string; opening?: boolean }) {
  return (
    <div className={`giftbox${opening ? ' opening' : ''}`} aria-hidden="true">
      <div className="giftbox-lid">
        <span className="giftbox-bow" />
      </div>
      <div className="giftbox-base">{from && <span className="giftbox-tag">from {from}</span>}</div>
    </div>
  )
}

/** Opens the voucher: PDFs in a new tab, pictures full screen (bright, for scanning at the till). */
export function OpenVoucherButton({
  url,
  kind,
  className = 'primary',
}: {
  url: string
  kind: 'pdf' | 'image'
  className?: string
}) {
  const [showing, setShowing] = useState(false)
  if (kind === 'pdf') {
    return (
      <a className={className} href={url} target="_blank" rel="noopener noreferrer">
        📄 Open voucher
      </a>
    )
  }
  return (
    <>
      <button type="button" className={className} onClick={() => setShowing(true)}>
        🖼️ Show voucher
      </button>
      {showing && (
        <div className="voucher-viewer" role="dialog" aria-label="Voucher">
          <img src={url} alt="Voucher" />
          <button type="button" className="primary" onClick={() => setShowing(false)}>
            Close
          </button>
        </div>
      )}
    </>
  )
}

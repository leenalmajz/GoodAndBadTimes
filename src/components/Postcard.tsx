import type { ReactNode } from 'react'
import { CornIcon } from './CornIcon'

const dateLabel = (ms: number) =>
  new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()

/** A two-sided postcard that flips in 3D. */
export function Postcard({ flipped, front, back }: { flipped: boolean; front: ReactNode; back: ReactNode }) {
  return (
    <div className={`postcard-flip${flipped ? ' flipped' : ''}`}>
      <div className="postcard-inner">
        <div className="postcard postcard-front">{front}</div>
        <div className="postcard postcard-back">{back}</div>
      </div>
    </div>
  )
}

/** The default picture side, used when the sender didn't draw. */
export function DefaultFront() {
  return (
    <div className="default-front">
      <span className="default-front-text">Thinking of you</span>
      <CornIcon size={64} />
    </div>
  )
}

export function DrawingFront({ url }: { url: string }) {
  return <img className="drawing-image" src={url} alt="A drawing" />
}

/** The writing side: message on the left, stamp + address on the right. */
export function PostcardBack({
  to,
  from,
  date,
  message,
  overlay,
}: {
  to: string
  from: string
  date: number
  message: ReactNode
  overlay?: ReactNode
}) {
  return (
    <>
      <div className="back-layout">
        <div className="back-message">{message}</div>
        <div className="back-divider" />
        <div className="back-address">
          <div className="stamp">
            <CornIcon size={36} />
          </div>
          <div className="postmark">
            <span>PURPLE CORN</span>
            <span>{dateLabel(date)}</span>
          </div>
          <div className="address-lines">
            <div className="address-line">
              <span className="address-label">To</span> {to}
            </div>
            <div className="address-line">
              <span className="address-label">From</span> {from}
            </div>
          </div>
        </div>
      </div>
      {overlay}
    </>
  )
}

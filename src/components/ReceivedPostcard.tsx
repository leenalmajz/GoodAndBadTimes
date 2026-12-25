import type { FunctionReturnType } from 'convex/server'
import { useState } from 'react'
import type { api } from '../../convex/_generated/api'
import { useLock } from '../lib/useLock'
import { useOpenedFile, useOpenedJson } from '../lib/useOpened'
import { CornIcon } from './CornIcon'
import { NewYearFront } from './NewYearFront'
import { DefaultFront, DrawingFront, Postcard, PostcardBack } from './Postcard'
import { StickerLayer } from './StickerPlacer'

export type Card = FunctionReturnType<typeof api.postcards.inbox>['cards'][number]

/** How long the envelope takes to open. */
export const OPEN_ANIMATION_MS = 1100

/** A sealed (or opened) envelope to press. */
export function Envelope({
  card,
  open,
  disabled,
  onPress,
}: {
  card: Card
  open: boolean
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <button
      type="button"
      className={`envelope${open ? ' open' : ''}${card.design ? ' new-year' : ''}`}
      onClick={onPress}
      disabled={disabled}
      aria-label={
        card.opened
          ? `Read postcard from ${card.fromName}`
          : `Open ${card.design ? 'New Year ' : ''}envelope from ${card.fromName}`
      }
    >
      <span className="env-back" />
      <span className="env-card" />
      <span className="env-front">
        <span className="env-stamp">{card.design ? <span aria-hidden="true">🎆</span> : <CornIcon size={28} />}</span>
        <span className="env-from">From {card.fromName}</span>
        <span className="env-cta">{card.opened ? 'Tap to read again' : 'Press to open'}</span>
      </span>
      <span className="env-flap" />
    </button>
  )
}

/** An opened postcard. Tap it to turn it over. */
export function ReceivedPostcard({ card, me }: { card: Card; me: string }) {
  const { keys } = useLock()
  const locked = card.sealed !== undefined
  const text = useOpenedJson<{ message: string }>(card.sealed, keys)
  const drawing = useOpenedFile(card.drawingUrl, locked, keys)
  const message = locked ? (text.is === 'open' ? text.value.message : undefined) : card.message
  const drawingUrl = drawing.is === 'open' ? drawing.value : undefined
  // The side with something to look at first.
  const [flipped, setFlipped] = useState(!card.drawingUrl && !card.design)
  return (
    <button
      type="button"
      className="postcard-button reveal"
      aria-label={flipped ? 'Turn over to the picture' : 'Turn over to the message'}
      onClick={() => setFlipped((f) => !f)}
    >
      <Postcard
        flipped={flipped}
        front={
          <>
            {card.design ? <NewYearFront /> : drawingUrl ? <DrawingFront url={drawingUrl} /> : <DefaultFront />}
            <StickerLayer stickers={card.stickers.filter((s) => s.side === 'front')} size={40} />
          </>
        }
        back={
          <PostcardBack
            to={me}
            from={card.fromName}
            date={card.sentAt}
            message={
              <p className="postcard-text">
                {text.is === 'locked' ? '🔒 Locked. Enter your code under Buddies to read it.' : (message ?? '')}
              </p>
            }
            overlay={<StickerLayer stickers={card.stickers.filter((s) => s.side === 'back')} size={40} />}
          />
        }
      />
    </button>
  )
}

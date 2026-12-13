import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { CornIcon } from './CornIcon'
import { DefaultFront, DrawingFront, Postcard, PostcardBack } from './Postcard'
import { StickerLayer } from './StickerPlacer'

type Card = FunctionReturnType<typeof api.postcards.inbox>['cards'][number]

const OPEN_ANIMATION_MS = 1100

/** Envelopes to swipe between; tap one to open it and read the postcard. */
export function OpenPost({ onBack }: { onBack: () => void }) {
  const inbox = useQuery(api.postcards.inbox)
  const open = useMutation(api.postcards.open)
  const [active, setActive] = useState(0)
  const [opening, setOpening] = useState<Id<'postcards'> | null>(null)
  const [reading, setReading] = useState<Id<'postcards'> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const railRef = useRef<HTMLDivElement>(null)

  if (!inbox) return <main className="screen center muted">Loading…</main>

  // Newest first, as the server returns them; the order doesn't change as envelopes open.
  const cards = inbox.cards
  const readingCard = reading ? cards.find((c) => c._id === reading) : undefined

  if (readingCard?.opened) {
    return <ReadPostcard card={readingCard} me={inbox.me} onClose={() => setReading(null)} />
  }

  if (cards.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card center-text">
          <p className="feed-emoji">📭</p>
          <h1>No postcards yet</h1>
          <p className="muted">When your buddies send you one, it'll wait here for you.</p>
        </section>
      </main>
    )
  }

  const scrollToIndex = (i: number) => {
    const rail = railRef.current
    if (rail) rail.scrollTo({ left: i * rail.clientWidth, behavior: 'smooth' })
  }

  const tapEnvelope = async (card: Card) => {
    if (card.opened) {
      setReading(card._id)
      return
    }
    if (!inbox.canOpen || opening) return
    setError(null)
    setOpening(card._id)
    try {
      await Promise.all([open({ postcardId: card._id }), new Promise((r) => setTimeout(r, OPEN_ANIMATION_MS))])
      setReading(card._id)
    } catch {
      setError("Couldn't open it. Check your connection and try again.")
    } finally {
      setOpening(null)
    }
  }

  return (
    <main className="screen checkin post-screen">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section className="center-text">
        <h1>Your post</h1>
        <p className="muted small">
          {cards.length === 1 ? 'Someone sent you a postcard.' : 'Swipe to pick which envelope to open.'}
        </p>
      </section>

      {!inbox.canOpen && (
        <p className="small center-text muted">
          These are saved for harder moments. They open after a check-in where you're not feeling okay.
        </p>
      )}

      <div
        className="envelope-rail"
        ref={railRef}
        onScroll={(e) => {
          const rail = e.currentTarget
          setActive(Math.round(rail.scrollLeft / rail.clientWidth))
        }}
      >
        {cards.map((card) => {
          const isOpening = opening === card._id
          return (
            <div key={card._id} className="envelope-slide">
              <button
                type="button"
                className={`envelope${card.opened || isOpening ? ' open' : ''}`}
                onClick={() => void tapEnvelope(card)}
                disabled={!card.opened && !inbox.canOpen}
                aria-label={card.opened ? `Read postcard from ${card.fromName}` : `Open envelope from ${card.fromName}`}
              >
                <span className="env-back" />
                <span className="env-card" />
                <span className="env-front">
                  <span className="env-stamp">
                    <CornIcon size={28} />
                  </span>
                  <span className="env-from">From {card.fromName}</span>
                  <span className="env-cta">{card.opened ? 'Tap to read again' : 'Press to open'}</span>
                </span>
                <span className="env-flap" />
              </button>
              <p className="muted small envelope-date">
                {new Date(card.sentAt).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
                {card.opened ? ' · opened' : ' · new'}
              </p>
            </div>
          )
        })}
      </div>

      {cards.length > 1 && (
        <div className="dots">
          {cards.map((c, i) => (
            <button
              key={c._id}
              type="button"
              className={`dot${i === active ? ' active' : ''}${c.opened ? '' : ' unread'}`}
              aria-label={`Envelope ${i + 1} from ${c.fromName}`}
              onClick={() => scrollToIndex(i)}
            />
          ))}
        </div>
      )}
      {error && <p className="error small center-text">{error}</p>}
    </main>
  )
}

function ReadPostcard({ card, me, onClose }: { card: Card; me: string; onClose: () => void }) {
  const [flipped, setFlipped] = useState(!card.drawingUrl)
  return (
    <main className="screen checkin post-screen">
      <section className="center-text">
        <h1>From {card.fromName} 💜</h1>
        <p className="muted small">Tap the card to turn it over.</p>
      </section>
      <button type="button" className="postcard-button reveal" onClick={() => setFlipped((f) => !f)}>
        <Postcard
          flipped={flipped}
          front={
            <>
              {card.drawingUrl ? <DrawingFront url={card.drawingUrl} /> : <DefaultFront />}
              <StickerLayer stickers={card.stickers.filter((s) => s.side === 'front')} size={40} />
            </>
          }
          back={
            <PostcardBack
              to={me}
              from={card.fromName}
              date={card.sentAt}
              message={<p className="postcard-text">{card.message ?? ''}</p>}
              overlay={<StickerLayer stickers={card.stickers.filter((s) => s.side === 'back')} size={40} />}
            />
          }
        />
      </button>
      <button type="button" className="secondary" onClick={onClose}>
        Back to envelopes
      </button>
    </main>
  )
}

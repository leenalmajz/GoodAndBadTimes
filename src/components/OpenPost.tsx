import { useMutation, useQuery } from 'convex/react'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useLock } from '../lib/useLock'
import { DeleteButton } from './DeleteButton'
import { lockFile, lockText } from '../lib/lockOlder'
import { LockOlder } from './LockOlder'
import { UnlockForm } from './PrivateLock'
import { type Card, Envelope, OPEN_ANIMATION_MS, ReceivedPostcard } from './ReceivedPostcard'

/** Envelopes to swipe between; tap one to open it and read the postcard. */
export function OpenPost({ onBack, onOpenGift }: { onBack: () => void; onOpenGift: (giftId: Id<'gifts'>) => void }) {
  const inbox = useQuery(api.postcards.inbox)
  const open = useMutation(api.postcards.open)
  const lockCard = useMutation(api.postcards.lock)
  const generateUploadUrl = useMutation(api.postcards.generateUploadUrl)
  const lock = useLock()
  const [active, setActive] = useState(0)
  const [opening, setOpening] = useState<Id<'postcards'> | null>(null)
  const [reading, setReading] = useState<Id<'postcards'> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const railRef = useRef<HTMLDivElement>(null)

  if (!inbox) return <main className="screen center muted">Loading…</main>

  // Newest first, as the server returns them; the order doesn't change as envelopes open.
  const cards = inbox.cards
  const locked = cards.some((c) => !c.canOpen)
  const readingCard = reading ? cards.find((c) => c._id === reading) : undefined

  if (readingCard?.opened) {
    return <ReadPostcard card={readingCard} me={inbox.me} onClose={() => setReading(null)} onOpenGift={onOpenGift} />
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
    if (!card.canOpen || opening) return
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

      {locked && (
        <p className="small center-text muted">
          {cards.some((c) => c.canOpen)
            ? "The sealed purple ones are saved for harder moments. They open after a check-in where you're not feeling okay."
            : "These are saved for harder moments. They open after a check-in where you're not feeling okay."}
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
              <Envelope
                card={card}
                open={card.opened || isOpening}
                onPress={() => void tapEnvelope(card)}
                disabled={!card.canOpen}
              />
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
      {lock.state === 'closed' && <UnlockForm />}
      <LockOlder
        // A New Year card without a message has nothing to lock.
        items={cards.filter((c) => c.opened && c.sealed === undefined && (c.message || c.drawingUrl))}
        one="postcard"
        many="postcards"
        lock={lock}
        lockOne={async (c, publicKey, keys) => {
          const sealed = await lockText({ message: c.message }, publicKey, keys)
          const drawingId = c.drawingUrl ? await lockFile(c.drawingUrl, await generateUploadUrl(), publicKey) : undefined
          await lockCard({ postcardId: c._id, sealed, drawingId })
        }}
      />
    </main>
  )
}

function ReadPostcard({
  card,
  me,
  onClose,
  onOpenGift,
}: {
  card: Card
  me: string
  onClose: () => void
  onOpenGift: (giftId: Id<'gifts'>) => void
}) {
  const { giftId } = card
  const remove = useMutation(api.postcards.remove)
  return (
    <main className="screen checkin post-screen">
      <section className="center-text">
        <h1>From {card.fromName} 💜</h1>
        <p className="muted small">Tap the card to turn it over.</p>
      </section>
      <ReceivedPostcard card={card} me={me} />
      {giftId && (
        <button type="button" className="primary" onClick={() => onOpenGift(giftId)}>
          See the gift that came with it 🎁
        </button>
      )}
      <button type="button" className="secondary" onClick={onClose}>
        Back to envelopes
      </button>
      <DeleteButton what="postcard" onDelete={() => remove({ postcardId: card._id })} />
    </main>
  )
}

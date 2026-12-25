import { useMutation } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { GiftReveal } from './GiftReveal'
import { type Card, Envelope, OPEN_ANIMATION_MS, ReceivedPostcard } from './ReceivedPostcard'

type Gift = FunctionReturnType<typeof api.gifts.inbox>[number]

/**
 * Which wrapped gifts pop up: 'auto' = all but those waiting for their postcard, 'later' = none,
 * 'all' = every one (they asked to unwrap). first: unwrap this one before the others.
 */
export type GiftMode = { show: 'auto' | 'later' | 'all'; first?: Id<'gifts'> }

/**
 * What buddies sent, full screen when the app opens: New Year postcards first, one at a time, then wrapped gifts.
 * A gift sent together with a postcard waits for it and follows straight after.
 */
export function PostReveal({
  cards,
  me,
  gifts,
  giftMode,
  onGiftMode,
}: {
  cards: Card[]
  me: string
  gifts: Gift[]
  giftMode: GiftMode
  onGiftMode: (mode: GiftMode) => void
}) {
  const open = useMutation(api.postcards.open)
  const [laterCards, setLaterCards] = useState<Id<'postcards'>[]>([])
  const [laterGifts, setLaterGifts] = useState<Id<'gifts'>[]>([])
  const [opening, setOpening] = useState<Id<'postcards'> | null>(null)
  const [reading, setReading] = useState<Id<'postcards'> | null>(null)
  // "Now your gift": the gift comes before any other postcard still waiting.
  const [unwrapping, setUnwrapping] = useState(false)
  const [error, setError] = useState(false)

  // Oldest first. Regular postcards aren't shown here: they wait in "Your post" for a harder day.
  const waiting = cards.filter((c) => c.design && !c.opened && !laterCards.includes(c._id)).reverse()
  const current = unwrapping ? undefined : (cards.find((c) => c._id === (reading ?? opening)) ?? waiting[0])

  const readyGifts = gifts.filter((g) => {
    if (g.opened || giftMode.show === 'all') return true
    if (laterGifts.includes(g._id)) return false
    return !cards.some((c) => c._id === g.postcardId && !c.opened)
  })
  // GiftReveal starts with the last one.
  const first = readyGifts.find((g) => g._id === giftMode.first)
  const ordered = first ? [...readyGifts.filter((g) => g !== first), first] : readyGifts

  const giftReveal = (
    <GiftReveal
      gifts={ordered}
      hidden={giftMode.show === 'later' || current !== undefined}
      onLater={() => {
        setUnwrapping(false)
        onGiftMode({ show: 'later' })
      }}
      onDone={() => setUnwrapping(false)}
    />
  )
  if (!current) return giftReveal

  const gift = gifts.find((g) => g.postcardId === current._id && !g.opened)

  const press = async () => {
    if (opening) return
    navigator.vibrate?.([30, 40, 30])
    setError(false)
    setOpening(current._id)
    try {
      await Promise.all([open({ postcardId: current._id }), new Promise((r) => setTimeout(r, OPEN_ANIMATION_MS))])
      setReading(current._id)
    } catch {
      setError(true)
    } finally {
      setOpening(null)
    }
  }
  const later = () => {
    setError(false)
    setLaterCards((l) => [...l, current._id])
    if (gift) {
      setLaterGifts((l) => [...l, gift._id])
      if (giftMode.show === 'all') onGiftMode({ show: 'auto' })
    }
    setReading(null)
  }

  return (
    <>
      {giftReveal}
      <div className="gift-overlay post-overlay" role="dialog" aria-label={`New Year postcard from ${current.fromName}`}>
        <p className="gift-overlay-title">
          <strong>{current.fromName}</strong> sent you a New Year postcard{gift ? ' and a gift' : ''} 🎆
        </p>
        {reading === current._id && current.opened ? (
          <>
            <div className="post-overlay-card">
              <ReceivedPostcard key={current._id} card={current} me={me} />
              <p className="post-overlay-hint">Tap the card to turn it over</p>
            </div>
            <div className="gift-overlay-actions">
              {gift ? (
                <>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      onGiftMode({ show: 'auto', first: gift._id })
                      setUnwrapping(true)
                      setReading(null)
                    }}
                  >
                    Now your gift 🎁
                  </button>
                  <button type="button" className="link-button gift-later" onClick={later}>
                    Later
                  </button>
                </>
              ) : (
                <button type="button" className="secondary" onClick={() => setReading(null)}>
                  {waiting.length > 0 ? `Next postcard (${waiting.length} more) 💌` : 'Keep it in my post 💜'}
                </button>
              )}
              <p className="muted small center-text">You can find it any time under Get support → Open post.</p>
            </div>
          </>
        ) : (
          <>
            <div className="post-overlay-envelope">
              <Envelope card={current} open={opening === current._id} onPress={() => void press()} />
            </div>
            {error && <p role="alert">Couldn't open it. Check your connection and try again.</p>}
            {opening === null && (
              <button type="button" className="link-button gift-later" onClick={later}>
                Later
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}

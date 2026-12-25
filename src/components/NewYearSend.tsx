import { useConvex, useMutation, useQuery } from 'convex/react'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { giftShop } from '../../convex/giftShops'
import { NEW_YEAR } from '../../convex/newYearEvent'
import { sealJson } from '../lib/seal'
import { uploadVoucher } from '../lib/voucher'
import { NewYearFront } from './NewYearFront'
import type { NewYearKind } from './NewYearInvite'
import { Postcard, PostcardBack } from './Postcard'
import { type GiftDraft, SendGift } from './SendGift'
import { StickerLayer } from './StickerPlacer'
import { type CardDraft, WritePostcard } from './WritePostcard'
import { Voucher } from './Voucher'

/** Sending from the New Year invitation: a postcard, a gift, or both in one go. */
export function NewYearSend({
  kind,
  toId,
  followUp = false,
  onBack,
  onOpenBuddies,
  onAddOther,
}: {
  kind: NewYearKind
  toId?: Id<'users'>
  /** The second of two: don't offer the first one again. */
  followUp?: boolean
  onBack: () => void
  onOpenBuddies: () => void
  onAddOther: (kind: NewYearKind, toId: Id<'users'>) => void
}) {
  if (kind === 'postcard') {
    return (
      <WritePostcard
        newYear
        initialTo={toId}
        onBack={onBack}
        onOpenBuddies={onOpenBuddies}
        onAddGift={followUp ? undefined : (to) => onAddOther('gift', to)}
      />
    )
  }
  if (kind === 'gift') {
    return (
      <SendGift
        newYear
        initialTo={toId}
        onBack={onBack}
        onOpenBuddies={onOpenBuddies}
        onAddPostcard={followUp ? undefined : (to) => onAddOther('postcard', to)}
      />
    )
  }
  return <SendBoth onBack={onBack} onOpenBuddies={onOpenBuddies} onAddOther={onAddOther} />
}

type Step = 'card' | 'gift' | 'review' | 'sent'

/** Make the card, add the gift, look at both, send once. Each step stays as it was left when going back. */
function SendBoth({
  onBack,
  onOpenBuddies,
  onAddOther,
}: {
  onBack: () => void
  onOpenBuddies: () => void
  onAddOther: (kind: NewYearKind, toId: Id<'users'>) => void
}) {
  const me = useQuery(api.users.me)
  const convex = useConvex()
  const sendBoth = useMutation(api.newYear.sendTogether)
  const sendCard = useMutation(api.postcards.send)
  const sendGift = useMutation(api.gifts.send)
  const generateUploadUrl = useMutation(api.gifts.generateUploadUrl)
  const [step, setStep] = useState<Step>('card')
  const [card, setCard] = useState<CardDraft | null>(null)
  const [gift, setGift] = useState<GiftDraft | null>(null)
  const [removed, setRemoved] = useState<'card' | 'gift' | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [today] = useState(() => Date.now())
  // The voucher already uploaded by a try that failed afterwards.
  const uploaded = useRef<{ blob: Blob; id: Id<'_storage'> } | null>(null)

  const go = (next: Step) => {
    setStep(next)
    window.scrollTo({ top: 0 })
  }

  const send = async () => {
    if (!card || !gift || busy) return
    setBusy(true)
    setError(null)
    try {
      // The card is locked for them, if they've turned their lock on.
      const publicKey = await convex.query(api.locks.keyFor, { userId: card.toId })
      const content = {
        ...(publicKey ? { sealed: await sealJson(publicKey, { message: card.message }) } : { message: card.message }),
        stickers: card.stickers,
      }
      if (removed === 'gift') {
        await sendCard({ toId: card.toId, ...content, design: NEW_YEAR.design })
      } else {
        if (uploaded.current?.blob !== gift.file.blob) {
          uploaded.current = { blob: gift.file.blob, id: await uploadVoucher(gift.file, await generateUploadUrl()) }
        }
        const voucher = { shopId: gift.shopId, amount: gift.amount, note: gift.note, fileId: uploaded.current.id }
        if (removed === 'card') await sendGift({ toId: card.toId, ...voucher, newYear: true })
        else await sendBoth({ toId: card.toId, card: content, gift: voucher })
      }
      go('sent')
    } catch {
      setError("Couldn't send it, so nothing was sent. Everything is still here: check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  if (step === 'sent' && card) {
    return (
      <main className="screen checkin">
        <section className="card center-text">
          <p className="feed-emoji">{removed === 'gift' ? '🎆' : removed === 'card' ? '🎁' : '🎆🎁'}</p>
          <h1>Sent to {card.toName}</h1>
          <p className="muted">They can open it as soon as they open Purple Corn.</p>
        </section>
        {removed && (
          <button
            type="button"
            className="primary"
            onClick={() => onAddOther(removed === 'gift' ? 'gift' : 'postcard', card.toId)}
          >
            {removed === 'gift' ? `Add a gift for ${card.toName} 🎁` : `Add a postcard for ${card.toName} 🎆`}
          </button>
        )}
        <button type="button" className={removed ? 'secondary' : 'primary'} onClick={onBack}>
          Done
        </button>
      </main>
    )
  }

  const shop = gift ? giftShop(gift.shopId) : undefined

  return (
    <>
      <div className={step === 'card' ? undefined : 'step-hidden'}>
        <WritePostcard
          newYear
          onBack={onBack}
          onOpenBuddies={onOpenBuddies}
          onReady={(draft) => {
            setCard(draft)
            go('gift')
          }}
        />
      </div>
      {card && (
        <div className={step === 'gift' ? undefined : 'step-hidden'}>
          <SendGift
            fixedTo={{ userId: card.toId, username: card.toName }}
            onBack={() => go('card')}
            onOpenBuddies={onOpenBuddies}
            onReady={(draft) => {
              setGift(draft)
              setRemoved(null)
              go('review')
            }}
          />
        </div>
      )}
      {step === 'review' && card && gift && shop && (
        <main className="screen checkin gift-screen">
          <button type="button" className="link-button back" onClick={() => go('gift')}>
            ← Back
          </button>
          <section>
            <h1>For {card.toName}</h1>
            <p className="muted">
              {removed ? 'Only one of them will be sent.' : 'They open the postcard first, then unwrap the gift.'}
            </p>
          </section>

          <section className="review-item">
            <div className="review-head">
              <h2>Postcard</h2>
              {removed === 'card' ? (
                <button type="button" className="link-button" onClick={() => setRemoved(null)}>
                  Put it back
                </button>
              ) : (
                <span>
                  <button type="button" className="link-button" onClick={() => go('card')}>
                    Edit
                  </button>
                  {removed === null && (
                    <button type="button" className="link-button" onClick={() => setRemoved('card')}>
                      Remove
                    </button>
                  )}
                </span>
              )}
            </div>
            {removed !== 'card' && (
              <button
                type="button"
                className="postcard-button"
                aria-label="Turn the postcard over"
                onClick={() => setFlipped((f) => !f)}
              >
                <Postcard
                  flipped={flipped}
                  front={
                    <>
                      <NewYearFront />
                      <StickerLayer stickers={card.stickers.filter((s) => s.side === 'front')} size={40} />
                    </>
                  }
                  back={
                    <PostcardBack
                      to={card.toName}
                      from={me?.username ?? '…'}
                      date={today}
                      message={<p className="postcard-text">{card.message ?? ''}</p>}
                      overlay={<StickerLayer stickers={card.stickers.filter((s) => s.side === 'back')} size={40} />}
                    />
                  }
                />
              </button>
            )}
          </section>

          <section className="review-item">
            <div className="review-head">
              <h2>Gift</h2>
              {removed === 'gift' ? (
                <button type="button" className="link-button" onClick={() => setRemoved(null)}>
                  Put it back
                </button>
              ) : (
                <span>
                  <button type="button" className="link-button" onClick={() => go('gift')}>
                    Edit
                  </button>
                  {removed === null && (
                    <button type="button" className="link-button" onClick={() => setRemoved('gift')}>
                      Remove
                    </button>
                  )}
                </span>
              )}
            </div>
            {removed !== 'gift' && (
              <Voucher shop={shop} amount={gift.amount} to={card.toName} from={me?.username ?? undefined} note={gift.note} />
            )}
          </section>

          {error && (
            <p role="alert" className="error small">
              {error}
            </p>
          )}
          <button type="button" className="primary" disabled={busy} onClick={() => void send()}>
            {busy
              ? 'Sending…'
              : removed === 'gift'
                ? 'Send the postcard 🎆'
                : removed === 'card'
                  ? 'Send the gift 🎁'
                  : 'Send both 🎆🎁'}
          </button>
        </main>
      )}
    </>
  )
}

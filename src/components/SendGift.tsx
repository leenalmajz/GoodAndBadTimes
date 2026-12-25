import { useMutation, useQuery } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { GIFT_CATEGORIES, GIFT_SHOPS, WUNSCH_ALL_SHOPS_URL, giftShop, type GiftCategoryId } from '../../convex/giftShops'
import { compressPhoto } from '../lib/image'
import { euros } from '../lib/money'
import { type VoucherFile, uploadVoucher } from '../lib/voucher'
import { GiftBox, Voucher } from './Voucher'

const MAX_NOTE = 300
const MAX_FILE_BYTES = 10 * 1024 * 1024

type Stage =
  | { s: 'home' }
  | { s: 'category'; cat: GiftCategoryId }
  | { s: 'shop'; shopId: string }
  | { s: 'add'; shopId: string }
  | { s: 'sent'; shopId: string; to: Person }

/** A gift that's ready but not sent yet. */
export type GiftDraft = { shopId: string; amount: number; note?: string; file: VoucherFile }

/** What's been entered on the "Wrap your gift" step, kept when going back to pick another shop. */
type Entered = { note: string; file: VoucherFile | null }

type Person = { userId: Id<'users'>; username: string }

const shopsIn = (cat: GiftCategoryId) => GIFT_SHOPS.filter((s) => s.category === cat)

/**
 * Pick a shop, add a voucher, send it. newYear: sent from the New Year invitation. initialTo: who it's for.
 * onReady: hand the finished gift over instead of sending it (it goes out together with a postcard to fixedTo).
 * onAddPostcard: offered after it's sent.
 */
export function SendGift({
  newYear = false,
  initialTo,
  fixedTo,
  onBack,
  onOpenBuddies,
  onReady,
  onAddPostcard,
}: {
  newYear?: boolean
  initialTo?: Id<'users'>
  fixedTo?: Person
  onBack: () => void
  onOpenBuddies: () => void
  onReady?: (draft: GiftDraft) => void
  onAddPostcard?: (toId: Id<'users'>) => void
}) {
  const buddies = useQuery(api.postcards.contacts)
  const contacts = fixedTo ? [fixedTo] : buddies
  const [entered, setEntered] = useState<Entered>({ note: '', file: null })
  const { file } = entered
  useEffect(
    () => () => {
      if (file?.url) URL.revokeObjectURL(file.url)
    },
    [file],
  )
  const [stage, setStage] = useState<Stage>({ s: 'home' })

  if (contacts === undefined) return <main className="screen center muted">Loading…</main>
  if (contacts.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card">
          <h1>Who's it for?</h1>
          <p className="muted">Gifts go to your buddies. Add a buddy first, or ask someone to add you.</p>
          <button type="button" className="primary" onClick={onOpenBuddies}>
            Go to Buddies
          </button>
        </section>
      </main>
    )
  }

  const openCategory = (cat: GiftCategoryId) => {
    const shops = shopsIn(cat)
    setStage(shops.length === 1 ? { s: 'shop', shopId: shops[0].id } : { s: 'category', cat })
  }

  if (stage.s === 'sent') {
    const shop = giftShop(stage.shopId)
    return (
      <main className="screen checkin gift-screen">
        <section className="center-text gift-sent">
          <GiftBox from={undefined} />
          <h1>Wrapped and sent 🎁</h1>
          <p className="muted">
            Your {shop?.name} voucher is on its way to {stage.to.username}. They'll unwrap it next time they open Purple Corn.
          </p>
        </section>
        {onAddPostcard && (
          <button type="button" className="primary" onClick={() => onAddPostcard(stage.to.userId)}>
            Add a New Year postcard for {stage.to.username} 🎆
          </button>
        )}
        <button type="button" className={onAddPostcard ? 'secondary' : 'primary'} onClick={onBack}>
          Done
        </button>
        <button type="button" className="secondary" onClick={() => setStage({ s: 'home' })}>
          Send another gift
        </button>
      </main>
    )
  }

  if (stage.s === 'add') {
    const shop = giftShop(stage.shopId)
    if (!shop) return null
    return (
      <AddVoucher
        key={shop.id}
        shopId={shop.id}
        contacts={contacts}
        initialTo={initialTo}
        newYear={newYear}
        entered={entered}
        onEntered={(change) => setEntered((e) => ({ ...e, ...change }))}
        onReady={onReady}
        onBack={() => setStage({ s: 'shop', shopId: shop.id })}
        onSent={(to) => {
          setEntered({ note: '', file: null })
          setStage({ s: 'sent', shopId: shop.id, to })
        }}
      />
    )
  }

  if (stage.s === 'shop') {
    const shop = giftShop(stage.shopId)
    if (!shop) return null
    const siblings = shopsIn(shop.category)
    return (
      <main className="screen checkin gift-screen">
        <button
          type="button"
          className="link-button back"
          onClick={() => setStage(siblings.length > 1 ? { s: 'category', cat: shop.category } : { s: 'home' })}
        >
          ← Back
        </button>
        <Voucher shop={shop} amount={shop.amount} />
        <section>
          <h1>
            {shop.emoji} {shop.name}
          </h1>
          <p className="gift-amount-note">{shop.amountNote}</p>
          <p>{shop.description}</p>
        </section>
        <ol className="gift-steps">
          <li>Buy the voucher on their website. It opens in a new tab.</li>
          <li>Come back here and add the voucher (PDF or a picture).</li>
          <li>Write a little note. We wrap it up for your buddy 🎁</li>
        </ol>
        <a
          className="primary"
          href={shop.buyUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setStage({ s: 'add', shopId: shop.id })}
        >
          Buy voucher ↗
        </a>
        <button type="button" className="secondary" onClick={() => setStage({ s: 'add', shopId: shop.id })}>
          I already have it
        </button>
      </main>
    )
  }

  if (stage.s === 'category') {
    const cat = GIFT_CATEGORIES.find((c) => c.id === stage.cat)!
    const shops = shopsIn(stage.cat)
    return (
      <main className="screen checkin gift-screen">
        <button type="button" className="link-button back" onClick={() => setStage({ s: 'home' })}>
          ← Back
        </button>
        <section>
          <h1>
            {cat.emoji} {cat.title}
          </h1>
          <p className="muted">
            {stage.cat === 'wunsch'
              ? 'A Wunschgutschein can be swapped for any of 150+ shops. Pick what to suggest. They can still choose another shop.'
              : 'Pick a place.'}
          </p>
        </section>
        <div className={stage.cat === 'wunsch' ? 'gift-shop-grid' : 'gift-shop-list'}>
          {shops.map((shop) => (
            <button
              key={shop.id}
              type="button"
              className="gift-shop"
              style={{ '--accent': shop.color } as React.CSSProperties}
              onClick={() => setStage({ s: 'shop', shopId: shop.id })}
            >
              <span className="gift-shop-emoji" aria-hidden="true">
                {shop.emoji}
              </span>
              <span className="gift-shop-text">
                <strong>{shop.name}</strong>
                <span className="muted small">{shop.amountNote}</span>
              </span>
            </button>
          ))}
        </div>
        {stage.cat === 'wunsch' && (
          <a className="secondary" href={WUNSCH_ALL_SHOPS_URL} target="_blank" rel="noopener noreferrer">
            See all shops included ↗
          </a>
        )}
      </main>
    )
  }

  return (
    <main className="screen checkin gift-screen">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Send a gift</h1>
        <p className="muted">Buy a small voucher, add a note, and we'll wrap it up for your buddy.</p>
      </section>
      <div className="gift-categories">
        {GIFT_CATEGORIES.map((c) => (
          <button key={c.id} type="button" className={`gift-category c-${c.id}`} onClick={() => openCategory(c.id)}>
            <span className="gift-category-emoji" aria-hidden="true">
              {c.emoji}
            </span>
            <span>
              <strong>{c.title}</strong>
              <span className="gift-category-sub">{c.sub}</span>
            </span>
          </button>
        ))}
      </div>
      {!onReady && <SentGifts />}
    </main>
  )
}

function SentGifts() {
  const sent = useQuery(api.gifts.sent)
  if (!sent || sent.length === 0) return null
  const label = { wrapped: '🎁 Still wrapped', opened: '✨ Unwrapped', used: '💜 Used' }
  return (
    <section className="gift-sent-list">
      <h2>Gifts you've sent</h2>
      {sent.map((g) => {
        const shop = giftShop(g.shopId)
        return (
          <div key={g._id} className="gift-sent-row">
            <span aria-hidden="true">{shop?.emoji ?? '🎁'}</span>
            <span className="gift-sent-what">
              <strong>
                {shop?.name ?? 'Voucher'} · {euros(g.amount)}
              </strong>
              <span className="muted small">
                to {g.toName} · {new Date(g.sentAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}
              </span>
            </span>
            <span className={`gift-status s-${g.status}`}>{label[g.status]}</span>
          </div>
        )
      })}
    </section>
  )
}

function AddVoucher({
  shopId,
  contacts,
  initialTo,
  newYear,
  entered: { note, file },
  onEntered,
  onReady,
  onBack,
  onSent,
}: {
  shopId: string
  contacts: Person[]
  initialTo?: Id<'users'>
  newYear: boolean
  entered: Entered
  onEntered: (change: Partial<Entered>) => void
  onReady?: (draft: GiftDraft) => void
  onBack: () => void
  onSent: (to: Person) => void
}) {
  const shop = giftShop(shopId)!
  const me = useQuery(api.users.me)
  const generateUploadUrl = useMutation(api.gifts.generateUploadUrl)
  const send = useMutation(api.gifts.send)
  const [chosenTo, setChosenTo] = useState<Id<'users'> | ''>(initialTo ?? '')
  const [amount, setAmount] = useState(String(shop.amount))
  const setNote = (n: string) => onEntered({ note: n })
  const setFile = (f: VoucherFile | null) => onEntered({ file: f })
  const [preparing, setPreparing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pdfInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)

  const toId = chosenTo || (contacts.length === 1 ? contacts[0].userId : '')
  const toName = contacts.find((c) => c.userId === toId)?.username ?? ''
  const value = Number(amount.replace(',', '.'))
  const amountOk = Number.isFinite(value) && value > 0 && value <= 500
  const canSend = toId !== '' && file !== null && amountOk && !busy && !preparing

  const pick = async (f: File | undefined) => {
    if (!f) return
    setError(null)
    if (f.type === 'application/pdf') {
      if (f.size > MAX_FILE_BYTES) return setError('That PDF is too big (max 10 MB).')
      setFile({ blob: f, kind: 'pdf', name: f.name })
      return
    }
    if (!f.type.startsWith('image/') && f.type !== '') return setError('Please choose a PDF or a picture.')
    setPreparing(true)
    try {
      // Keep it big enough that barcodes and QR codes still scan at the till.
      const blob = await compressPhoto(f, 2200)
      setFile({ blob, kind: 'image', name: f.name, url: URL.createObjectURL(blob) })
    } catch {
      setError("Couldn't open that file. Try a PDF or a different picture.")
    } finally {
      setPreparing(false)
    }
  }

  const wrapAndSend = async () => {
    if (!file || toId === '') return
    if (onReady) {
      onReady({ shopId: shop.id, amount: value, note: note.trim() || undefined, file })
      return
    }
    setBusy(true)
    setError(null)
    try {
      const fileId = await uploadVoucher(file, await generateUploadUrl())
      await send({
        toId,
        shopId: shop.id,
        amount: value,
        note: note.trim() || undefined,
        fileId,
        newYear: newYear || undefined,
      })
      onSent({ userId: toId, username: toName })
    } catch {
      setError("Couldn't send the gift. Check your connection and try again.")
      setBusy(false)
    }
  }

  return (
    <main className="screen checkin gift-screen">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Wrap your gift</h1>
        <p className="muted">Add the voucher you bought and a little note.</p>
      </section>

      <Voucher
        shop={shop}
        amount={amountOk ? value : shop.amount}
        to={toName || undefined}
        from={me?.username ?? undefined}
        note={note.trim() || undefined}
      />

      {contacts.length > 1 && (
        <label className="field">
          <span>For</span>
          <select value={toId} onChange={(e) => setChosenTo(e.target.value as Id<'users'>)}>
            <option value="" disabled>
              Choose a buddy
            </option>
            {contacts.map((c) => (
              <option key={c.userId} value={c.userId}>
                {c.username}
              </option>
            ))}
          </select>
        </label>
      )}

      <input
        ref={pdfInput}
        type="file"
        accept="application/pdf"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <div className="field">
        <span>The voucher</span>
        {preparing ? (
          <p className="voucher-file muted">Opening…</p>
        ) : file ? (
          <div className="voucher-file">
            {file.url ? <img src={file.url} alt="" /> : <span className="voucher-drop-icon">📄</span>}
            <span className="voucher-file-name">
              <strong>{file.kind === 'pdf' ? file.name : 'Photo of the voucher'}</strong>
              <span className="muted small">{file.kind === 'pdf' ? 'PDF' : 'Photo'} · ready to wrap</span>
            </span>
            <button type="button" className="link-button" onClick={() => setFile(null)}>
              Remove
            </button>
          </div>
        ) : (
          <div className="voucher-add-buttons">
            <button type="button" className="voucher-drop" onClick={() => pdfInput.current?.click()}>
              <span className="voucher-drop-icon">📄</span>
              <strong>Add PDF</strong>
              <span className="muted small">The one they emailed you</span>
            </button>
            <button type="button" className="voucher-drop" onClick={() => photoInput.current?.click()}>
              <span className="voucher-drop-icon">📷</span>
              <strong>Add photo</strong>
              <span className="muted small">A picture or screenshot</span>
            </button>
          </div>
        )}
      </div>

      <label className="field">
        <span>Amount (€)</span>
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!amountOk} />
      </label>

      <label className="field">
        <span>Note</span>
        <textarea
          value={note}
          maxLength={MAX_NOTE}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Write something kind…"
          rows={3}
        />
      </label>
      <div className="chips">
        {shop.notes.map((n) => (
          <button key={n} type="button" className="chip" aria-pressed={note === n} onClick={() => setNote(n)}>
            {n}
          </button>
        ))}
      </div>

      {error && <p className="error small">{error}</p>}
      <button type="button" className="primary" disabled={!canSend} onClick={() => void wrapAndSend()}>
        {onReady ? 'Next: look at both' : busy ? 'Wrapping…' : `Wrap & send${toName ? ` to ${toName}` : ''} 🎁`}
      </button>
    </main>
  )
}

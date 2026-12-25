import { useConvex, useMutation, useQuery } from 'convex/react'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { NEW_YEAR, newYearOn } from '../../convex/newYearEvent'
import { MAX_STICKERS } from '../../convex/stickers'
import { strokesToBlob, type Stroke } from '../lib/drawing'
import { sealJson } from '../lib/seal'
import { uploadFile } from '../lib/upload'
import { tzOffset } from '../lib/tzOffset'
import { useStickerPlacer } from '../lib/useStickerPlacer'
import { DrawingCanvas } from './DrawingCanvas'
import { NewYearFront } from './NewYearFront'
import { Postcard, PostcardBack } from './Postcard'
import { StickerGhost, StickerLayer, StickerTab, StickerTray } from './StickerPlacer'

const COLORS = ['#2a1f45', '#7c4dff', '#e91e63', '#ff9800', '#4caf50', '#2196f3']
const SIZES = [6, 14, 28]
const MAX_MESSAGE = 500
const CARD_STICKER = 40

/** A New Year card that's ready but not sent yet. */
export type CardDraft = {
  toId: Id<'users'>
  toName: string
  message?: string
  stickers: { id: string; x: number; y: number; r: number; side: 'front' | 'back' }[]
}

/**
 * Write and send a postcard. newYear: start with the New Year front. initialTo: who it's for.
 * onReady: hand the finished New Year card over instead of sending it (it goes out together with a gift).
 * onAddGift: offered after a New Year card is sent.
 */
export function WritePostcard({
  newYear: startNewYear = false,
  initialTo,
  onBack,
  onOpenBuddies,
  onReady,
  onAddGift,
}: {
  newYear?: boolean
  initialTo?: Id<'users'>
  onBack: () => void
  onOpenBuddies: () => void
  onReady?: (draft: CardDraft) => void
  onAddGift?: (toId: Id<'users'>) => void
}) {
  const convex = useConvex()
  const contacts = useQuery(api.postcards.contacts)
  const me = useQuery(api.users.me)
  const generateUploadUrl = useMutation(api.postcards.generateUploadUrl)
  const send = useMutation(api.postcards.send)

  const [chosenTo, setToId] = useState<Id<'users'> | ''>(initialTo ?? '')
  const [today] = useState(() => Date.now())
  const [side, setSide] = useState<'front' | 'back'>(startNewYear ? 'front' : 'back')
  const [newYear, setNewYear] = useState(startNewYear)
  const [eventOn] = useState(() => newYearOn(Date.now(), tzOffset()))
  const [message, setMessage] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(SIZES[1])
  // One stroke list shared by the small canvas and the full-screen one.
  const strokes = useRef<Stroke[]>([])
  const [strokeCount, setStrokeCount] = useState(0)
  const [version, setVersion] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const stickers = useStickerPlacer<'front' | 'back'>(MAX_STICKERS, side)
  const onSide = (s: 'front' | 'back') => stickers.placed.filter((p) => p.side === s)
  // Called after strokes change, so every canvas repaints and the count stays right.
  const redraw = () => {
    setStrokeCount(strokes.current.length)
    setVersion((n) => n + 1)
  }
  const drawingEmpty = strokeCount === 0

  // With a single buddy, they're the default recipient.
  const toId = chosenTo || (contacts?.length === 1 ? contacts[0].userId : '')

  const toName = contacts?.find((c) => c.userId === toId)?.username ?? '…'
  const canSend = toId !== '' && (newYear || message.trim() !== '' || !drawingEmpty || stickers.placed.length > 0) && !busy

  if (contacts === undefined) return <main className="screen center muted">Loading…</main>

  if (contacts.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card">
          <h1>Who's it for?</h1>
          <p className="muted">Postcards go to your buddies. Add a buddy first, or ask someone to add you.</p>
          <button type="button" className="primary" onClick={onOpenBuddies}>
            Go to Buddies
          </button>
        </section>
      </main>
    )
  }

  if (sentTo) {
    return (
      <main className="screen checkin">
        <section className="card center-text">
          <p className="feed-emoji">💌</p>
          <h1>Sent to {sentTo}</h1>
          <p className="muted">
            {newYear
              ? 'They can open it as soon as they open Purple Corn.'
              : "It'll wait in an envelope until they need it most."}
          </p>
        </section>
        {newYear && onAddGift && toId !== '' && (
          <button type="button" className="primary" onClick={() => onAddGift(toId)}>
            Add a gift for {sentTo} 🎁
          </button>
        )}
        <button
          type="button"
          className={newYear && onAddGift ? 'secondary' : 'primary'}
          onClick={() => {
            setSentTo(null)
            setMessage('')
            strokes.current.length = 0
            stickers.clear()
            redraw()
            setSide(newYear ? 'front' : 'back')
          }}
        >
          Write another
        </button>
        <button type="button" className="secondary" onClick={onBack}>
          Done
        </button>
      </main>
    )
  }

  const tools = (
    <div className="draw-tools">
      <div className="swatches">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className="swatch"
            style={{ background: c }}
            aria-label={`Color ${c}`}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
          />
        ))}
        <button
          type="button"
          className="swatch swatch-eraser"
          aria-label="Eraser"
          aria-pressed={color === 'eraser'}
          onClick={() => setColor('eraser')}
        >
          ⌫
        </button>
      </div>
      <div className="tool-row">
        {SIZES.map((s) => (
          <button
            key={s}
            type="button"
            className="size-button"
            aria-label={`Brush size ${s}`}
            aria-pressed={size === s}
            onClick={() => setSize(s)}
          >
            <span style={{ width: s / 2 + 4, height: s / 2 + 4 }} />
          </button>
        ))}
        <button
          type="button"
          className="small-button"
          onClick={() => {
            strokes.current.pop()
            redraw()
          }}
          disabled={drawingEmpty}
        >
          Undo
        </button>
        <button
          type="button"
          className="small-button"
          onClick={() => {
            strokes.current.length = 0
            redraw()
          }}
          disabled={drawingEmpty}
        >
          Clear
        </button>
      </div>
    </div>
  )

  if (fullscreen) {
    return (
      <div className="draw-fullscreen">
        <div className="draw-fullscreen-top">
          <span className="muted small">One finger draws · two fingers zoom</span>
          <button type="button" className="primary-small small-button" onClick={() => setFullscreen(false)}>
            Done
          </button>
        </div>
        <div className="draw-fullscreen-stage">
          <DrawingCanvas store={strokes} color={color} size={size} version={version} onChange={redraw} zoomable />
        </div>
        <div className="draw-fullscreen-tools">{tools}</div>
      </div>
    )
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>{newYear ? `New Year ${NEW_YEAR.year} postcard` : 'Virtual postcard'}</h1>
        <p className="muted small">
          {newYear
            ? 'Add stickers to the front or write on the back, if you like. They can open it right away.'
            : 'Draw on the front, write on the back, or both.'}
        </p>
      </section>

      {eventOn && !startNewYear && (
        <div className="chips" role="group" aria-label="Postcard design">
          <button type="button" className="chip" aria-pressed={!newYear} onClick={() => setNewYear(false)}>
            🎨 My own drawing
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={newYear}
            onClick={() => {
              setNewYear(true)
              setSide('front')
            }}
          >
            🎆 New Year {NEW_YEAR.year}
          </button>
        </div>
      )}

      <label className="field">
        <span>To</span>
        <select value={toId} onChange={(e) => setToId(e.target.value as Id<'users'>)}>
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

      <div className="side-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={side === 'front'} onClick={() => setSide('front')}>
          {newYear ? '🎆 Front · Stickers' : '🎨 Front · Draw'}
        </button>
        <button type="button" role="tab" aria-selected={side === 'back'} onClick={() => setSide('back')}>
          ✏️ Back · Write
        </button>
      </div>

      {stickers.trayOpen && (
        <p className="muted small center-text sticker-hint">
          {stickers.full
            ? `That's the most stickers (${MAX_STICKERS})`
            : `Drag a sticker onto the ${side === 'front' ? 'picture' : 'writing'} side`}
        </p>
      )}
      <div className="postcard-sticker-wrap">
        <Postcard
          flipped={side === 'back'}
          front={
            <>
              {newYear ? (
                <NewYearFront />
              ) : (
                <>
                  <DrawingCanvas store={strokes} color={color} size={size} version={version} onChange={redraw} />
                  {drawingEmpty && <span className="canvas-hint">Draw something here</span>}
                </>
              )}
              <StickerLayer
                stickers={onSide('front')}
                size={CARD_STICKER}
                placer={stickers}
                layerRef={side === 'front' ? stickers.surfaceRef : undefined}
              />
            </>
          }
          back={
            <PostcardBack
              to={toName}
              from={me?.username ?? '…'}
              date={today}
              message={
                <textarea
                  className="postcard-textarea"
                  value={message}
                  maxLength={MAX_MESSAGE}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write something kind…"
                  aria-label="Message"
                />
              }
              overlay={
                <StickerLayer
                  stickers={onSide('back')}
                  size={CARD_STICKER}
                  placer={stickers}
                  layerRef={side === 'back' ? stickers.surfaceRef : undefined}
                />
              }
            />
          }
        />
        <StickerTab placer={stickers} className="card-tab" />
        <StickerTray placer={stickers} size={26} className="card-tray" />
      </div>
      <StickerGhost placer={stickers} size={CARD_STICKER + 8} />

      {side === 'front' && newYear ? (
        <p className="muted small">Tap the star to add stickers.</p>
      ) : side === 'front' ? (
        <>
          {tools}
          <button type="button" className="secondary" onClick={() => setFullscreen(true)}>
            ⤢ Draw full screen
          </button>
        </>
      ) : (
        <p className="muted small char-count">
          {message.length}/{MAX_MESSAGE}
        </p>
      )}

      {error && <p className="error small">{error}</p>}
      <button
        type="button"
        className="primary"
        disabled={!canSend}
        onClick={async () => {
          if (toId === '') return
          const placed = stickers.placements().map(({ id, x, y, r, side: s }) => ({
            id,
            x,
            y,
            r,
            side: s ?? ('back' as const),
          }))
          if (onReady) {
            onReady({ toId, toName, message: message.trim() || undefined, stickers: placed })
            return
          }
          setBusy(true)
          setError(null)
          try {
            // Locked for them, if they've turned their lock on.
            const publicKey = await convex.query(api.locks.keyFor, { userId: toId })
            const text = message.trim() || undefined
            let drawingId: Id<'_storage'> | undefined
            if (!newYear && strokes.current.length > 0) {
              const blob = await strokesToBlob(strokes.current)
              if (!blob) throw new Error('drawing')
              drawingId = await uploadFile(await generateUploadUrl(), blob, 'image/png', publicKey)
            }
            await send({
              toId,
              ...(publicKey ? { sealed: await sealJson(publicKey, { message: text }) } : { message: text }),
              drawingId,
              stickers: placed,
              design: newYear ? NEW_YEAR.design : undefined,
            })
            setSentTo(toName)
          } catch {
            setError("Couldn't send your postcard. Check your connection and try again.")
          } finally {
            setBusy(false)
          }
        }}
      >
        {onReady ? 'Next: add a gift 🎁' : busy ? 'Sending…' : `Send to ${toId === '' ? '…' : toName}`}
      </button>
    </main>
  )
}

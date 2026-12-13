import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { MAX_STICKERS, STICKER_IDS, STICKER_NAMES, isStickerId, type StickerId } from '../../convex/stickers'
import { strokesToBlob, type Stroke } from '../lib/drawing'
import { compressPhoto } from '../lib/image'
import { CornIcon } from './CornIcon'
import { DrawingCanvas } from './DrawingCanvas'
import { Sticker } from './Sticker'

type Entry = FunctionReturnType<typeof api.journal.pages>[number]
type Page = { kind: 'intro' } | { kind: 'entry'; entry: Entry } | { kind: 'blank' }

const COVER_MS = 900
const FLIP_MS = 650
const SKETCH_COLORS = ['#2a1f45', '#7c4dff', '#e91e63', '#ff9800', '#4caf50', '#2196f3']
const SKETCH_SIZES = [4, 10, 20]
const TILTS = [-8, 6, -3, 9, -6, 4]
const STICKER_SIZE = 46

type Placed = { key: number; id: StickerId; x: number; y: number; r: number }
type Drag = { id: StickerId; from: number | 'tray'; startX: number; startY: number; x: number; y: number }

const stickerStyle = (s: { x: number; y: number; r: number }) => ({
  left: `${s.x}%`,
  top: `${s.y}%`,
  transform: `translate(-50%, -50%) rotate(${s.r}deg)`,
})
const inside = (r: DOMRect | undefined, x: number, y: number) =>
  !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom

const longDate = (ms: number) =>
  new Date(ms).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function Journal({ onBack }: { onBack: () => void }) {
  const entries = useQuery(api.journal.pages)
  const me = useQuery(api.users.me)
  const remove = useMutation(api.journal.remove)
  const [cover, setCover] = useState<'closed' | 'opening' | 'open'>('closed')
  const [index, setIndex] = useState<number | null>(null)
  const [jumpTo, setJumpTo] = useState<Id<'journalEntries'> | null>(null)
  const [flip, setFlip] = useState<{ from: number; to: number } | null>(null)
  const [editing, setEditing] = useState(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  if (entries === undefined) return <main className="screen center muted">Loading…</main>

  const pages: Page[] = [{ kind: 'intro' }, ...entries.map((entry) => ({ kind: 'entry' as const, entry })), { kind: 'blank' }]
  const lastIndex = pages.length - 1
  // Open at the newest entry (or the blank page for a new journal), or at a just-saved entry.
  const jumpIndex = jumpTo ? pages.findIndex((p) => p.kind === 'entry' && p.entry._id === jumpTo) : -1
  const current = Math.min(jumpIndex >= 0 ? jumpIndex : (index ?? Math.max(1, entries.length)), lastIndex)

  const turnTo = (to: number) => {
    if (flip || to < 0 || to > lastIndex || to === current) return
    setJumpTo(null)
    setFlip({ from: current, to })
    window.setTimeout(() => {
      setIndex(to)
      setFlip(null)
    }, FLIP_MS)
  }

  if (editing) {
    return (
      <JournalEditor
        onCancel={() => setEditing(false)}
        onSaved={(id) => {
          setJumpTo(id)
          setEditing(false)
        }}
      />
    )
  }

  const renderPage = (i: number) => (
    <JournalPage
      page={pages[i]}
      number={i}
      username={me?.username ?? ''}
      count={entries.length}
      onAdd={() => setEditing(true)}
      onDelete={async (id) => {
        if (!confirm('Tear out this page? It will be deleted for good.')) return
        await remove({ entryId: id })
        setJumpTo(null)
        setIndex(Math.max(1, i - 1))
      }}
    />
  )

  if (cover !== 'open') {
    return (
      <main className="screen checkin journal-screen">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <div className="book">
          <div className="sheet-page">{renderPage(current)}</div>
          <button
            type="button"
            className={`journal-cover${cover === 'opening' ? ' opening' : ''}`}
            aria-label="Open your journal"
            onClick={() => {
              if (cover !== 'closed') return
              setCover('opening')
              window.setTimeout(() => setCover('open'), COVER_MS)
            }}
          >
            <span className="cover-face">
              <span className="cover-title">My Journal</span>
              <span className="cover-sticker">
                <CornIcon size={64} />
              </span>
              <span className="cover-hint">Tap to open</span>
              <span className="cover-band" />
            </span>
          </button>
        </div>
      </main>
    )
  }

  // While flipping forward the new page waits underneath; backwards, the old one does.
  const underneath = flip ? (flip.to > flip.from ? flip.to : flip.from) : current
  const turning = flip ? (flip.to > flip.from ? flip.from : flip.to) : null

  return (
    <main className="screen checkin journal-screen">
      <div className="journal-top">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <button type="button" className="ribbon" onClick={() => setEditing(true)}>
          ＋ New entry
        </button>
      </div>
      <div
        className="book open"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const start = swipe.current
          swipe.current = null
          if (!start) return
          const dx = e.clientX - start.x
          const dy = e.clientY - start.y
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) turnTo(dx < 0 ? current + 1 : current - 1)
        }}
      >
        <div className="sheet-page">{renderPage(underneath)}</div>
        {flip && turning !== null && (
          <div className={`turning ${flip.to > flip.from ? 'forward' : 'backward'}`}>
            <div className="turning-front sheet-page">{renderPage(turning)}</div>
            <div className="turning-back" />
          </div>
        )}
      </div>
      <div className="journal-nav">
        <button type="button" className="page-arrow" onClick={() => turnTo(current - 1)} disabled={current === 0} aria-label="Previous page">
          ‹
        </button>
        <span className="muted small">
          {current === 0 ? 'Inside cover' : current === lastIndex ? 'Blank page' : `Page ${current} of ${entries.length}`}
        </span>
        <button type="button" className="page-arrow" onClick={() => turnTo(current + 1)} disabled={current === lastIndex} aria-label="Next page">
          ›
        </button>
      </div>
    </main>
  )
}

function JournalPage({
  page,
  number,
  username,
  count,
  onAdd,
  onDelete,
}: {
  page: Page
  number: number
  username: string
  count: number
  onAdd: () => void
  onDelete: (id: Id<'journalEntries'>) => void
}) {
  if (page.kind === 'intro') {
    return (
      <div className="paper intro-page">
        <p className="intro-small">This journal belongs to</p>
        <p className="intro-name">{username || '…'}</p>
        <p className="intro-small">
          {count === 0 ? 'No pages written yet' : `${count} ${count === 1 ? 'page' : 'pages'} written`}
        </p>
        <p className="intro-quote">“Feelings are visitors. Let them come and go.”</p>
      </div>
    )
  }
  if (page.kind === 'blank') {
    return (
      <div className="paper ruled">
        <button type="button" className="blank-add" onClick={onAdd}>
          ＋ Write a new entry
        </button>
      </div>
    )
  }
  const { entry } = page
  const legacy = entry.stickers.flatMap((s) => (!('x' in s) && isStickerId(s.id) ? [s.id] : []))
  const placed = entry.stickers.flatMap((s) => ('x' in s && isStickerId(s.id) ? [{ id: s.id, x: s.x, y: s.y, r: s.r }] : []))
  return (
    <div className="paper ruled">
      {placed.length > 0 && (
        <div className="sticker-layer" aria-hidden="true">
          {placed.map((st, i) => (
            <span key={i} className="placed-sticker" style={stickerStyle(st)}>
              <Sticker id={st.id} size={STICKER_SIZE} />
            </span>
          ))}
        </div>
      )}
      <div className="page-head">
        <span className="page-date">{longDate(entry._creationTime)}</span>
        <span className="page-time">{time(entry._creationTime)}</span>
      </div>
      {entry.title && <h2 className="page-title">{entry.title}</h2>}
      <div className="page-body" onPointerDown={(e) => e.stopPropagation()}>
        {entry.body && <p className="page-text">{entry.body}</p>}
        {entry.drawingUrl && <img className="page-sketch" src={entry.drawingUrl} alt="Sketch" />}
        {entry.photoUrl && (
          <figure className="page-photo">
            <img src={entry.photoUrl} alt="Photo" />
          </figure>
        )}
        {legacy.length > 0 && (
          <div className="page-stickers">
            {legacy.map((id, i) => (
              <span key={i} style={{ transform: `rotate(${TILTS[i % TILTS.length]}deg)` }}>
                <Sticker id={id} size={54} />
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="page-foot">
        <button type="button" className="tear-out" onClick={() => onDelete(entry._id)}>
          Tear out
        </button>
        <span className="page-number">{number}</span>
      </div>
    </div>
  )
}

type Media = 'none' | 'sketch' | 'photo'

function JournalEditor({ onCancel, onSaved }: { onCancel: () => void; onSaved: (id: Id<'journalEntries'>) => void }) {
  const add = useMutation(api.journal.add)
  const generateUploadUrl = useMutation(api.journal.generateUploadUrl)
  const [today] = useState(() => Date.now())
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [media, setMedia] = useState<Media>('none')
  const [fullscreen, setFullscreen] = useState(false)
  const strokes = useRef<Stroke[]>([])
  const [strokeCount, setStrokeCount] = useState(0)
  const [version, setVersion] = useState(0)
  const [color, setColor] = useState(SKETCH_COLORS[0])
  const [size, setSize] = useState(SKETCH_SIZES[1])
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [preparingPhoto, setPreparingPhoto] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const [placed, setPlaced] = useState<Placed[]>([])
  const [trayOpen, setTrayOpen] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const paperRef = useRef<HTMLDivElement>(null)
  const trayRef = useRef<HTMLDivElement>(null)
  const nextKey = useRef(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Free the preview URL when the photo changes or the editor closes.
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url)
  }, [photo])

  const redraw = () => {
    setStrokeCount(strokes.current.length)
    setVersion((n) => n + 1)
  }

  const startSketch = () => {
    if (media === 'photo' && !confirm('Swap your photo for a sketch?')) return
    setPhoto(null)
    setMedia('sketch')
  }
  const removeSketch = () => {
    if (strokeCount > 0 && !confirm('Remove your sketch?')) return
    strokes.current = []
    redraw()
    setMedia('none')
  }
  const pickPhoto = () => {
    if (media === 'sketch' && strokeCount > 0 && !confirm('Swap your sketch for a photo?')) return
    photoInput.current?.click()
  }
  const onPhotoPicked = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setPreparingPhoto(true)
    try {
      const blob = await compressPhoto(file)
      strokes.current = []
      redraw()
      setPhoto({ blob, url: URL.createObjectURL(blob) })
      setMedia('photo')
    } catch {
      setError("Couldn't open that picture. Try a different one.")
    } finally {
      setPreparingPhoto(false)
    }
  }
  const full = placed.length >= MAX_STICKERS

  const startDrag = (e: React.PointerEvent, id: StickerId, from: number | 'tray') => {
    if (from === 'tray' && full) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, from, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY })
  }
  const moveDrag = (e: React.PointerEvent) => {
    if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY })
  }
  const endDrag = () => {
    if (!drag) return
    setDrag(null)
    const paper = paperRef.current?.getBoundingClientRect()
    if (!paper) return
    const tapped = Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 8
    const toPage = (x: number, y: number) => ({
      x: Math.min(95, Math.max(5, ((x - paper.left) / paper.width) * 100)),
      y: Math.min(95, Math.max(5, ((y - paper.top) / paper.height) * 100)),
    })
    if (drag.from === 'tray') {
      // A tap drops the sticker in the middle of the page; a drag drops it where you let go.
      const onPage = inside(paper, drag.x, drag.y) && !inside(trayRef.current?.getBoundingClientRect(), drag.x, drag.y)
      if (!tapped && !onPage) return
      const at = tapped ? { x: 40 + Math.random() * 20, y: 40 + Math.random() * 20 } : toPage(drag.x, drag.y)
      const key = nextKey.current++
      setPlaced((list) => [...list, { key, id: drag.id, ...at, r: Math.round(Math.random() * 24 - 12) }])
      navigator.vibrate?.(15)
      return
    }
    if (tapped) return
    const from = drag.from
    // Dropped back on the tray or off the page: peel it off.
    if (!inside(paper, drag.x, drag.y) || inside(trayRef.current?.getBoundingClientRect(), drag.x, drag.y)) {
      setPlaced((list) => list.filter((s) => s.key !== from))
      return
    }
    setPlaced((list) => list.map((s) => (s.key === from ? { ...s, ...toPage(drag.x, drag.y) } : s)))
  }
  const dragHandlers = (id: StickerId, from: number | 'tray') => ({
    onPointerDown: (e: React.PointerEvent) => startDrag(e, id, from),
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: () => setDrag(null),
  })

  const upload = async (blob: Blob, type: string) => {
    const res = await fetch(await generateUploadUrl(), { method: 'POST', headers: { 'Content-Type': type }, body: blob })
    if (!res.ok) throw new Error('upload')
    return ((await res.json()) as { storageId: Id<'_storage'> }).storageId
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      let drawingId: Id<'_storage'> | undefined
      let photoId: Id<'_storage'> | undefined
      if (media === 'sketch' && strokes.current.length > 0) {
        const blob = await strokesToBlob(strokes.current)
        if (!blob) throw new Error('sketch')
        drawingId = await upload(blob, 'image/png')
      }
      if (media === 'photo' && photo) photoId = await upload(photo.blob, 'image/jpeg')
      const stickers = placed.map(({ id, x, y, r }) => ({ id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r }))
      const id = await add({ title: title.trim() || undefined, body, drawingId, photoId, stickers })
      onSaved(id)
    } catch {
      setError("Couldn't save this page. Check your connection and try again.")
      setBusy(false)
    }
  }

  const sketchTools = (
    <>
      <div className="tool-row">
        {SKETCH_COLORS.map((c) => (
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
        <button type="button" className="swatch swatch-eraser" aria-label="Eraser" aria-pressed={color === 'eraser'} onClick={() => setColor('eraser')}>
          ⌫
        </button>
      </div>
      <div className="tool-row">
        {SKETCH_SIZES.map((s) => (
          <button key={s} type="button" className="size-button" aria-label={`Brush size ${s}`} aria-pressed={size === s} onClick={() => setSize(s)}>
            <span style={{ width: s / 2 + 4, height: s / 2 + 4 }} />
          </button>
        ))}
        <button
          type="button"
          className="small-button"
          disabled={strokeCount === 0}
          onClick={() => {
            strokes.current.pop()
            redraw()
          }}
        >
          Undo
        </button>
        <button
          type="button"
          className="small-button"
          disabled={strokeCount === 0}
          onClick={() => {
            strokes.current.length = 0
            redraw()
          }}
        >
          Clear
        </button>
      </div>
    </>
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
        <div className="draw-fullscreen-tools">{sketchTools}</div>
      </div>
    )
  }

  const empty = !body.trim() && strokeCount === 0 && !photo && placed.length === 0

  return (
    <main className="screen checkin journal-screen">
      <div className="journal-top">
        <button type="button" className="link-button back" onClick={onCancel}>
          ← Back to journal
        </button>
        {trayOpen && (
          <span className="muted small">{full ? `Page is full (${MAX_STICKERS})` : 'Drag a sticker onto the page'}</span>
        )}
      </div>
      <div className="book open editing">
        <div className="sheet-page">
          <div className="paper ruled" ref={paperRef}>
            <div className="sticker-layer">
              {placed.map((st) => (
                <span
                  key={st.key}
                  className={`placed-sticker editable${drag?.from === st.key ? ' lifted' : ''}`}
                  style={stickerStyle(st)}
                  role="img"
                  aria-label={`${STICKER_NAMES[st.id]} sticker. Drag to move, drag off the page to remove.`}
                  {...dragHandlers(st.id, st.key)}
                >
                  <Sticker id={st.id} size={STICKER_SIZE} />
                </span>
              ))}
            </div>
            <button
              type="button"
              className={`sticker-tab${trayOpen ? ' open' : ''}`}
              aria-expanded={trayOpen}
              aria-label={trayOpen ? 'Close stickers' : 'Stickers'}
              onClick={() => setTrayOpen((o) => !o)}
            >
              <Sticker id="star" size={30} />
            </button>
            {trayOpen && (
              <div className="sticker-tray" ref={trayRef} aria-label="Stickers: drag one onto the page">
                {STICKER_IDS.map((id) => (
                  <span
                    key={id}
                    className={`tray-sticker${full ? ' full' : ''}`}
                    role="img"
                    aria-label={STICKER_NAMES[id]}
                    {...dragHandlers(id, 'tray')}
                  >
                    <Sticker id={id} size={34} />
                  </span>
                ))}
              </div>
            )}
            <div className="page-head">
              <span className="page-date">{longDate(today)}</span>
              <span className="page-time">{time(today)}</span>
            </div>
            <input
              className="page-title-input"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (optional)"
              aria-label="Title"
            />
            <textarea
              className="page-textarea"
              value={body}
              maxLength={10000}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Dear journal…"
              aria-label="Entry"
              autoFocus
            />
            {media === 'sketch' && (
              <div className="sketch-box">
                <DrawingCanvas store={strokes} color={color} size={size} version={version} onChange={redraw} />
              </div>
            )}
            {media === 'photo' && photo && (
              <figure className="page-photo editing">
                <img src={photo.url} alt="Your photo" />
              </figure>
            )}
          </div>
        </div>
      </div>

      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void onPhotoPicked(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {media === 'sketch' && (
        <>
          {sketchTools}
          <div className="attach-row">
            <button type="button" className="secondary" onClick={() => setFullscreen(true)}>
              ⤢ Sketch full screen
            </button>
            <button type="button" className="link-button" onClick={removeSketch}>
              Remove sketch
            </button>
          </div>
        </>
      )}
      {media === 'photo' && (
        <div className="attach-row">
          <button type="button" className="secondary" onClick={pickPhoto}>
            Change photo
          </button>
          <button type="button" className="link-button" onClick={() => {
            setPhoto(null)
            setMedia('none')
          }}>
            Remove photo
          </button>
        </div>
      )}

      <div className="attach-buttons">
        {media !== 'sketch' && (
          <button type="button" className="attach" onClick={startSketch}>
            <span aria-hidden="true">✏️</span> Sketch
          </button>
        )}
        {media !== 'photo' && (
          <button type="button" className="attach" onClick={pickPhoto} disabled={preparingPhoto}>
            <span aria-hidden="true">🖼️</span> {preparingPhoto ? 'Opening…' : 'Photo'}
          </button>
        )}
      </div>


      {drag && (
        <span className="sticker-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <Sticker id={drag.id} size={STICKER_SIZE + 8} />
        </span>
      )}
      {error && <p className="error small">{error}</p>}
      <button type="button" className="primary" disabled={busy || empty} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save to journal'}
      </button>
    </main>
  )
}

import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { MAX_STICKERS, isStickerId } from '../../convex/stickers'
import { strokesToBlob, type Stroke } from '../lib/drawing'
import { compressPhoto } from '../lib/image'
import { clearDraft, loadDraft, storeDraft } from '../lib/journalDraft'
import { sealJson } from '../lib/seal'
import { uploadFile } from '../lib/upload'
import { useLock } from '../lib/useLock'
import { useOpenedFile, useOpenedJson } from '../lib/useOpened'
import { useStickerPlacer } from '../lib/useStickerPlacer'
import { CornIcon } from './CornIcon'
import { DrawingCanvas } from './DrawingCanvas'
import { lockFile, lockText } from '../lib/lockOlder'
import { LockOlder } from './LockOlder'
import { LockSetup, UnlockForm } from './PrivateLock'
import { Sticker } from './Sticker'
import { StickerGhost, StickerLayer, StickerTab, StickerTray } from './StickerPlacer'

type Entry = FunctionReturnType<typeof api.journal.pages>[number]
type Page = { kind: 'intro' } | { kind: 'entry'; entry: Entry } | { kind: 'blank' }

const COVER_MS = 900
const FLIP_MS = 650
const SKETCH_COLORS = ['#2a1f45', '#7c4dff', '#e91e63', '#ff9800', '#4caf50', '#2196f3']
const SKETCH_SIZES = [4, 10, 20]
const TILTS = [-8, 6, -3, 9, -6, 4]
const STICKER_SIZE = 46

const longDate = (ms: number) =>
  new Date(ms).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function Journal({ onBack }: { onBack: () => void }) {
  const entries = useQuery(api.journal.pages)
  const me = useQuery(api.users.me)
  const remove = useMutation(api.journal.remove)
  const lockPage = useMutation(api.journal.lock)
  const generateUploadUrl = useMutation(api.journal.generateUploadUrl)
  const lock = useLock()
  const [lockSetup, setLockSetup] = useState(false)
  const [cover, setCover] = useState<'closed' | 'opening' | 'open'>('closed')
  const [index, setIndex] = useState<number | null>(null)
  const [jumpTo, setJumpTo] = useState<Id<'journalEntries'> | null>(null)
  const [flip, setFlip] = useState<{ from: number; to: number } | null>(null)
  const [editing, setEditing] = useState(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  if (entries === undefined || me === undefined || lock.state === 'loading') return <main className="screen center muted">Loading…</main>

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
        owner={me?.username ?? ''}
        publicKey={lock.publicKey}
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
      keys={lock.keys}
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
        {lock.state === 'off' && (
          <button type="button" className="secondary" onClick={() => setLockSetup(true)}>
            🔒 Lock my journal, so only I can read it
          </button>
        )}
        {lockSetup && <LockSetup onClose={() => setLockSetup(false)} />}
        {lock.state === 'closed' && <UnlockForm />}
        <LockOlder
          items={entries.filter((e) => e.sealed === undefined)}
          one="page"
          many="pages"
          lock={lock}
          lockOne={async (e, publicKey, keys) => {
            const sealed = await lockText({ title: e.title, body: e.body }, publicKey, keys)
            const drawingId = e.drawingUrl ? await lockFile(e.drawingUrl, await generateUploadUrl(), publicKey) : undefined
            const photoId = e.photoUrl ? await lockFile(e.photoUrl, await generateUploadUrl(), publicKey) : undefined
            await lockPage({ entryId: e._id, sealed, drawingId, photoId })
          }}
        />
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
  keys,
  number,
  username,
  count,
  onAdd,
  onDelete,
}: {
  page: Page
  keys: CryptoKey[]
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
  return <EntryPage entry={page.entry} number={number} keys={keys} onDelete={onDelete} />
}

function EntryPage({
  entry,
  number,
  keys,
  onDelete,
}: {
  entry: Entry
  number: number
  keys: CryptoKey[]
  onDelete: (id: Id<'journalEntries'>) => void
}) {
  const locked = entry.sealed !== undefined
  const text = useOpenedJson<{ title: string; body: string }>(entry.sealed, keys)
  const drawing = useOpenedFile(entry.drawingUrl, locked, keys)
  const photo = useOpenedFile(entry.photoUrl, locked, keys)
  const { title, body } = !locked ? entry : text.is === 'open' ? text.value : {}
  const legacy = entry.stickers.flatMap((s) => (!('x' in s) && isStickerId(s.id) ? [s.id] : []))
  const placed = entry.stickers.flatMap((s) => ('x' in s ? [s] : []))
  return (
    <div className="paper ruled">
      {placed.length > 0 && <StickerLayer stickers={placed} size={STICKER_SIZE} />}
      <div className="page-head">
        <span className="page-date">{longDate(entry._creationTime)}</span>
        <span className="page-time">{time(entry._creationTime)}</span>
      </div>
      {title && <h2 className="page-title">{title}</h2>}
      <div className="page-body" onPointerDown={(e) => e.stopPropagation()}>
        {text.is === 'locked' && (
          <p className="locked-note muted">🔒 This page is locked. Close the journal and enter your code to read it.</p>
        )}
        {body && <p className="page-text">{body}</p>}
        {drawing.is === 'open' && drawing.value && <img className="page-sketch" src={drawing.value} alt="Sketch" />}
        {photo.is === 'open' && photo.value && (
          <figure className="page-photo">
            <img src={photo.value} alt="Photo" />
          </figure>
        )}
        {(drawing.is === 'wait' || photo.is === 'wait') && <p className="muted small">Opening your picture…</p>}
        {(drawing.is === 'failed' || photo.is === 'failed') && (
          <p className="muted small">The picture couldn’t be loaded. Check your connection.</p>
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

function JournalEditor({
  owner,
  publicKey,
  onCancel,
  onSaved,
}: {
  owner: string
  /** What to lock this page with, or null while the lock is off. */
  publicKey: string | null
  onCancel: () => void
  onSaved: (id: Id<'journalEntries'>) => void
}) {
  const add = useMutation(api.journal.add)
  const generateUploadUrl = useMutation(api.journal.generateUploadUrl)
  const [today] = useState(() => Date.now())
  const [draft] = useState(() => loadDraft(owner))
  const [title, setTitle] = useState(draft.title)
  const [body, setBody] = useState(draft.body)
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
  const stickers = useStickerPlacer(MAX_STICKERS)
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

  const upload = async (blob: Blob, type: string) => uploadFile(await generateUploadUrl(), blob, type, publicKey)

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
      const placements = stickers.placements().map(({ id, x, y, r }) => ({ id, x, y, r }))
      const text = { title: title.trim() || undefined, body: body.trim() }
      const id = await add({
        ...(publicKey ? { body: '', sealed: await sealJson(publicKey, text) } : text),
        drawingId,
        photoId,
        stickers: placements,
      })
      clearDraft()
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

  const empty = !body.trim() && strokeCount === 0 && !photo && stickers.placed.length === 0

  return (
    <main className="screen checkin journal-screen">
      <div className="journal-top">
        <button type="button" className="link-button back" onClick={onCancel}>
          ← Back to journal
        </button>
        {!stickers.trayOpen && (draft.title || draft.body) && (
          <span className="muted small">Your unfinished page is still here</span>
        )}
        {stickers.trayOpen && (
          <span className="muted small">{stickers.full ? `Page is full (${MAX_STICKERS})` : 'Drag a sticker onto the page'}</span>
        )}
      </div>
      <div className="book open editing">
        <div className="sheet-page">
          <div className="paper ruled">
            <StickerLayer stickers={stickers.placed} size={STICKER_SIZE} placer={stickers} layerRef={stickers.surfaceRef} />
            <StickerTab placer={stickers} />
            <StickerTray placer={stickers} />
            <div className="page-head">
              <span className="page-date">{longDate(today)}</span>
              <span className="page-time">{time(today)}</span>
            </div>
            <input
              className="page-title-input"
              value={title}
              maxLength={120}
              onChange={(e) => {
                setTitle(e.target.value)
                storeDraft({ owner, title: e.target.value, body })
              }}
              placeholder="Title (optional)"
              aria-label="Title"
            />
            <textarea
              className="page-textarea"
              value={body}
              maxLength={10000}
              onChange={(e) => {
                setBody(e.target.value)
                storeDraft({ owner, title, body: e.target.value })
              }}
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


      <StickerGhost placer={stickers} size={STICKER_SIZE + 8} />
      {error && <p className="error small">{error}</p>}
      <button type="button" className="primary" disabled={busy || empty} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save to journal'}
      </button>
    </main>
  )
}

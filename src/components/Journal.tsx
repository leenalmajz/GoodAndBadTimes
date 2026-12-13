import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { strokesToBlob, type Stroke } from '../lib/drawing'
import { CornIcon } from './CornIcon'
import { DrawingCanvas } from './DrawingCanvas'

type Entry = FunctionReturnType<typeof api.journal.pages>[number]
type Page = { kind: 'intro' } | { kind: 'entry'; entry: Entry } | { kind: 'blank' }

const COVER_MS = 900
const FLIP_MS = 650
const SKETCH_COLORS = ['#2a1f45', '#7c4dff', '#e91e63', '#ff9800', '#4caf50', '#2196f3']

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
  return (
    <div className="paper ruled">
      <div className="page-head">
        <span className="page-date">{longDate(entry._creationTime)}</span>
        <span className="page-time">{time(entry._creationTime)}</span>
      </div>
      {entry.title && <h2 className="page-title">{entry.title}</h2>}
      <div className="page-body" onPointerDown={(e) => e.stopPropagation()}>
        {entry.body && <p className="page-text">{entry.body}</p>}
        {entry.drawingUrl && <img className="page-sketch" src={entry.drawingUrl} alt="Sketch" />}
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

function JournalEditor({ onCancel, onSaved }: { onCancel: () => void; onSaved: (id: Id<'journalEntries'>) => void }) {
  const add = useMutation(api.journal.add)
  const generateUploadUrl = useMutation(api.journal.generateUploadUrl)
  const [today] = useState(() => Date.now())
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [sketching, setSketching] = useState(false)
  const strokes = useRef<Stroke[]>([])
  const [strokeCount, setStrokeCount] = useState(0)
  const [version, setVersion] = useState(0)
  const [color, setColor] = useState(SKETCH_COLORS[0])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const redraw = () => {
    setStrokeCount(strokes.current.length)
    setVersion((n) => n + 1)
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      let drawingId: Id<'_storage'> | undefined
      if (strokes.current.length > 0) {
        const blob = await strokesToBlob(strokes.current)
        if (!blob) throw new Error('sketch')
        const res = await fetch(await generateUploadUrl(), {
          method: 'POST',
          headers: { 'Content-Type': 'image/png' },
          body: blob,
        })
        if (!res.ok) throw new Error('upload')
        drawingId = ((await res.json()) as { storageId: Id<'_storage'> }).storageId
      }
      const id = await add({ title: title.trim() || undefined, body, drawingId })
      onSaved(id)
    } catch {
      setError("Couldn't save this page. Check your connection and try again.")
      setBusy(false)
    }
  }

  return (
    <main className="screen checkin journal-screen">
      <div className="journal-top">
        <button type="button" className="link-button back" onClick={onCancel}>
          ← Back to journal
        </button>
      </div>
      <div className="book open editing">
        <div className="sheet-page">
          <div className="paper ruled">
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
            {sketching && (
              <div className="sketch-box">
                <DrawingCanvas store={strokes} color={color} size={10} version={version} onChange={redraw} />
              </div>
            )}
          </div>
        </div>
      </div>
      {sketching ? (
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
        </div>
      ) : (
        <button type="button" className="secondary" onClick={() => setSketching(true)}>
          ✏️ Add a sketch
        </button>
      )}
      {error && <p className="error small">{error}</p>}
      <button
        type="button"
        className="primary"
        disabled={busy || (!body.trim() && strokeCount === 0)}
        onClick={() => void save()}
      >
        {busy ? 'Saving…' : 'Save to journal'}
      </button>
    </main>
  )
}

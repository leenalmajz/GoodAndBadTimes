import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { HARD_EMOTIONS, LIGHTER_EMOTIONS, URGENT_EMOTIONS, moodLabel } from '../emotions'
import { MoodFace } from './MoodFace'

const CUSTOM_KEY = 'gbt.customEmotions'

function loadCustom(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

type Saved = { score: number; emotions: string[] }

export function CheckIn() {
  const [score, setScore] = useState(50)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [custom, setCustom] = useState<string[]>(loadCustom)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState('')
  const [showNote, setShowNote] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [skipped, setSkipped] = useState(false)
  const logMood = useMutation(api.moodLogs.log)

  const toggle = (emotion: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(emotion)) next.delete(emotion)
      else next.add(emotion)
      return next
    })

  const addCustom = () => {
    const name = draft.trim().slice(0, 40)
    setDraft('')
    setAdding(false)
    if (!name) return
    if (!custom.includes(name)) {
      const next = [...custom, name]
      setCustom(next)
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(next))
    }
    setSelected((prev) => new Set(prev).add(name))
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    const emotions = [...selected]
    try {
      await logMood({ score, emotions, note: note.trim() || undefined })
      setSaved({ score, emotions })
      window.scrollTo({ top: 0 })
      setSelected(new Set())
      setNote('')
      setShowNote(false)
      setScore(50)
    } catch {
      setError("Couldn't save your check-in. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  if (saved || skipped) {
    return (
      <AfterView
        saved={saved}
        onCheckIn={() => {
          setSaved(null)
          setSkipped(false)
          window.scrollTo({ top: 0 })
        }}
      />
    )
  }

  return (
    <main className="screen checkin">
      <section className="card mood-card">
        <div className="card-actions">
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setSkipped(true)
              window.scrollTo({ top: 0 })
            }}
          >
            Skip for now
          </button>
        </div>
        <h1>How are you feeling right now?</h1>
        <MoodFace score={score} />
        <p className="mood-label" aria-live="polite">
          {moodLabel(score)}
        </p>
        <input
          type="range"
          className="mood-slider"
          min={0}
          max={100}
          step={1}
          value={score}
          onChange={(e) => setScore(Number(e.target.value))}
          aria-label="Mood from 0, very bad, to 100, very good"
          aria-valuetext={`${score} — ${moodLabel(score)}`}
        />
        <div className="slider-ends muted">
          <span>Worst</span>
          <span>Best</span>
        </div>
      </section>

      <section className="card">
        <h2>What are you feeling?</h2>
        <p className="muted small">Pick as many as fit. It's okay if they don't make sense together.</p>
        <EmotionChips items={HARD_EMOTIONS} selected={selected} onToggle={toggle} />
        <h3 className="chip-group-title">Lighter feelings</h3>
        <EmotionChips items={LIGHTER_EMOTIONS} selected={selected} onToggle={toggle} />
        {custom.length > 0 && (
          <>
            <h3 className="chip-group-title">Yours</h3>
            <EmotionChips items={custom} selected={selected} onToggle={toggle} />
          </>
        )}
        {adding ? (
          <form
            className="add-emotion"
            onSubmit={(e) => {
              e.preventDefault()
              addCustom()
            }}
          >
            <input
              autoFocus
              value={draft}
              maxLength={40}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Name the feeling"
              aria-label="Your own feeling"
            />
            <button type="submit" className="secondary">
              Add
            </button>
          </form>
        ) : (
          <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
            + Add your own
          </button>
        )}
      </section>

      <section className="card">
        {showNote ? (
          <label className="field">
            <span>Anything else? (only you can see this)</span>
            <textarea
              value={note}
              maxLength={2000}
              rows={4}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What happened, what you need, anything…"
            />
          </label>
        ) : (
          <button type="button" className="link-button" onClick={() => setShowNote(true)}>
            + Add a note
          </button>
        )}
      </section>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="button" className="primary save-button" onClick={save} disabled={saving}>
        {saving ? 'Saving…' : 'Save check-in'}
      </button>
    </main>
  )
}

function EmotionChips({
  items,
  selected,
  onToggle,
}: {
  items: readonly string[]
  selected: Set<string>
  onToggle: (emotion: string) => void
}) {
  return (
    <div className="chips">
      {items.map((emotion) => (
        <button
          key={emotion}
          type="button"
          className="chip"
          aria-pressed={selected.has(emotion)}
          onClick={() => onToggle(emotion)}
        >
          {emotion}
        </button>
      ))}
    </div>
  )
}

/** Shown after saving a check-in, or after skipping it (saved is null). */
function AfterView({ saved, onCheckIn }: { saved: Saved | null; onCheckIn: () => void }) {
  const recent = useQuery(api.moodLogs.mine, { limit: 5 })
  const needsSupport =
    saved !== null && (saved.score < 20 || saved.emotions.some((e) => URGENT_EMOTIONS.has(e)))

  return (
    <main className="screen checkin">
      {saved ? (
        <section className="card center-text">
          <MoodFace score={saved.score} size={110} />
          <h1>Checked in</h1>
          <p className="muted">
            {saved.score < 35
              ? "Thank you for being honest with yourself. That's a hard thing to do right now."
              : 'Thanks for checking in with yourself.'}
          </p>
        </section>
      ) : (
        <section className="card center-text">
          <h1>That's okay</h1>
          <p className="muted">
            You don't have to put it into words right now. You can check in later, whenever it feels right.
          </p>
        </section>
      )}

      {needsSupport && (
        <section className="card support-card">
          <h2>You don't have to get through this alone</h2>
          <p>
            Reach out to your support person. If you might act on thoughts of hurting yourself, call your
            local emergency number or a crisis line now.
          </p>
          <a className="secondary block" href="https://findahelpline.com" target="_blank" rel="noreferrer">
            Find a crisis line near you
          </a>
        </section>
      )}

      <section className="card">
        <h2>Coming next</h2>
        <p className="muted small">Breathing aid, grounding tasks, journal and funny videos will live here.</p>
      </section>

      <section className="card">
        <h2>Recent check-ins</h2>
        {recent === undefined ? (
          <p className="muted small">Loading…</p>
        ) : recent.length === 0 ? (
          <p className="muted small">No check-ins yet.</p>
        ) : (
          <ul className="recent">
            {recent.map((log) => (
              <li key={log._id}>
                <MoodFace score={log.score} size={36} />
                <div>
                  <div className="recent-top">
                    <strong>{moodLabel(log.score)}</strong>
                    <span className="muted small">{formatTime(log._creationTime)}</span>
                  </div>
                  {log.emotions.length > 0 && <div className="muted small">{log.emotions.join(' · ')}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="secondary save-button" onClick={onCheckIn}>
        {saved ? 'New check-in' : 'Check in now'}
      </button>
    </main>
  )
}

function formatTime(ms: number): string {
  const d = new Date(ms)
  const sameDay = d.toDateString() === new Date().toDateString()
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return sameDay ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`
}

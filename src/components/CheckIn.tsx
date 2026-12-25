import { useMutation } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { HARD_EMOTIONS, LIGHTER_EMOTIONS, moodLabel } from '../emotions'
import { sealJson } from '../lib/seal'
import { useLock } from '../lib/useLock'
import { MyMoodPortrait } from './MoodPortrait'

type Category = 'hard' | 'lighter'
type CustomEmotions = Record<Category, string[]>

const CUSTOM_KEY = 'gbt.customEmotions.v2'
const LEGACY_CUSTOM_KEY = 'gbt.customEmotions' // flat list from before the split

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : [])

function loadCustom(): CustomEmotions {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<Category, unknown>>
      return { hard: strings(parsed.hard), lighter: strings(parsed.lighter) }
    }
    // Older custom feelings had no group; they were mostly hard ones.
    const legacy = strings(JSON.parse(localStorage.getItem(LEGACY_CUSTOM_KEY) ?? '[]'))
    return { hard: legacy, lighter: [] }
  } catch {
    return { hard: [], lighter: [] }
  }
}

export type Saved = { score: number; emotions: string[] }

/** The mood check-in. Calls onDone with what was saved, or null when skipped. */
export function CheckIn({ onDone }: { onDone: (saved: Saved | null) => void }) {
  const [score, setScore] = useState(55) // "Okay"
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [custom, setCustom] = useState<CustomEmotions>(loadCustom)
  const [note, setNote] = useState('')
  const [showNote, setShowNote] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const logMood = useMutation(api.moodLogs.log)
  const { publicKey } = useLock()

  const toggle = (emotion: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(emotion)) next.delete(emotion)
      else next.add(emotion)
      return next
    })

  const addCustom = (category: Category, raw: string) => {
    const name = raw.trim().slice(0, 40)
    if (!name) return
    const builtIn: readonly string[] = category === 'hard' ? HARD_EMOTIONS : LIGHTER_EMOTIONS
    if (!builtIn.includes(name) && !custom[category].includes(name)) {
      const next = { ...custom, [category]: [...custom[category], name] }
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
      const text = note.trim()
      await logMood({
        score,
        emotions,
        ...(text && (publicKey ? { sealedNote: await sealJson(publicKey, { note: text }) } : { note: text })),
        tzOffset: new Date().getTimezoneOffset(),
      })
      onDone({ score, emotions })
    } catch {
      setError("Couldn't save your check-in. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="screen checkin">
      <section className="card mood-card">
        <div className="card-actions">
          <button type="button" className="link-button" onClick={() => onDone(null)}>
            Skip for now
          </button>
        </div>
        <h1>How are you feeling right now?</h1>
        <MyMoodPortrait score={score} size={180} />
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
        <EmotionGroup
          label="Harder feelings"
          items={[...HARD_EMOTIONS, ...custom.hard]}
          selected={selected}
          onToggle={toggle}
          onAdd={(name) => addCustom('hard', name)}
        />
        <h3 className="chip-group-title">Lighter feelings</h3>
        <EmotionGroup
          label="Lighter feelings"
          items={[...LIGHTER_EMOTIONS, ...custom.lighter]}
          selected={selected}
          onToggle={toggle}
          onAdd={(name) => addCustom('lighter', name)}
        />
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

function EmotionGroup({
  label,
  items,
  selected,
  onToggle,
  onAdd,
}: {
  label: string
  items: readonly string[]
  selected: Set<string>
  onToggle: (emotion: string) => void
  onAdd: (name: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  return (
    <>
      <div className="chips" role="group" aria-label={label}>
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
        {!adding && (
          <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
            + Add your own
          </button>
        )}
      </div>
      {adding && (
        <form
          className="add-emotion"
          onSubmit={(e) => {
            e.preventDefault()
            onAdd(draft)
            setDraft('')
            setAdding(false)
          }}
        >
          <input
            autoFocus
            value={draft}
            maxLength={40}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (!draft.trim()) setAdding(false)
            }}
            placeholder="Name the feeling"
            aria-label={`Your own feeling (${label.toLowerCase()})`}
          />
          <button type="submit" className="secondary">
            Add
          </button>
        </form>
      )}
    </>
  )
}

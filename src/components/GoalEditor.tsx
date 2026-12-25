import { type FormEvent, useState } from 'react'

const TIMES = [1, 2, 3, 4, 5, 6, 7]

/** How many times a week, one tap. */
export function TimesPicker({ times, onChange }: { times: number; onChange: (times: number) => void }) {
  return (
    <fieldset className="week-times">
      <legend>Times this week</legend>
      {TIMES.map((n) => (
        <button key={n} type="button" aria-pressed={n === times} onClick={() => onChange(n)}>
          {n}
        </button>
      ))}
    </fieldset>
  )
}

/** Changing one goal, in place of its line: its words (and times a week), moving it to tomorrow, or deleting it. */
export function GoalEditor({
  text: first,
  times: firstTimes,
  busy,
  onSave,
  onDelete,
  onTomorrow,
  onClose,
}: {
  text: string
  /** Only weekly goals have one. */
  times?: number
  busy: boolean
  onSave: (text: string, times: number) => void
  onDelete: () => void
  onTomorrow?: () => void
  onClose: () => void
}) {
  const [text, setText] = useState(first)
  const [times, setTimes] = useState(firstTimes ?? 1)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim()) onSave(text, times)
  }

  return (
    <form className="goal-panel goal-editor" onSubmit={submit}>
      <input type="text" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} aria-label="Goal" />
      {firstTimes !== undefined && <TimesPicker times={times} onChange={setTimes} />}
      <div className="goal-panel-actions">
        <button type="button" className="link-button goal-delete" disabled={busy} onClick={onDelete}>
          Delete
        </button>
        <button type="button" className="link-button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="goal-add-button" disabled={busy || !text.trim()}>
          Save
        </button>
      </div>
      {onTomorrow && (
        <button type="button" className="link-button" disabled={busy} onClick={onTomorrow}>
          Move to tomorrow
        </button>
      )}
    </form>
  )
}

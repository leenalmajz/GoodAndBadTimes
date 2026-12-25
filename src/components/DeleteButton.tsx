import { useState } from 'react'
import { createPortal } from 'react-dom'

/** "Delete", with a small dialog that asks first. */
export function DeleteButton({
  what,
  warning = "It will be gone for good. The person who sent it won't be told.",
  onDelete,
}: {
  /** What's being deleted, as in "Delete this song?" */
  what: string
  warning?: string
  onDelete: () => Promise<unknown>
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  const remove = async () => {
    setBusy(true)
    setError(false)
    try {
      await onDelete()
      setAsking(false)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="link-button delete-link" onClick={() => setAsking(true)}>
        Delete
      </button>
      {asking &&
        createPortal(
          <div className="prompt-backdrop" role="dialog" aria-modal="true" aria-label={`Delete this ${what}?`}>
            <section className="prompt-sheet">
              <h2>Delete this {what}?</h2>
              <p className="muted">{warning}</p>
              {error && (
                <p role="alert" className="error small">
                  Couldn't delete it. Check your connection and try again.
                </p>
              )}
              <button type="button" className="primary danger" disabled={busy} onClick={() => void remove()}>
                {busy ? 'Deleting…' : 'Delete'}
              </button>
              <button type="button" className="secondary" disabled={busy} autoFocus onClick={() => setAsking(false)}>
                Keep it
              </button>
            </section>
          </div>,
          document.body,
        )}
    </>
  )
}

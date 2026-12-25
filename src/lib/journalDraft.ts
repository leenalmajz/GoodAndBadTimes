/**
 * The words of a journal page that isn't saved yet, so a reload, a notification or a phone that closes the app
 * doesn't lose them. They stay on this device, and go when the page is saved or its writer signs out.
 */
const KEY = 'purple-corn-journal-draft'
type Draft = { owner: string; title: string; body: string }

/** `owner`: whose journal it is, so nobody else who signs in here sees it. */
export function loadDraft(owner: string): { title: string; body: string } {
  try {
    const draft = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Draft | null
    if (draft?.owner === owner && typeof draft.title === 'string' && typeof draft.body === 'string') return draft
  } catch {
    // Nothing usable there: an empty page.
  }
  return { title: '', body: '' }
}

export function storeDraft(draft: Draft) {
  try {
    if (draft.title.trim() || draft.body.trim()) localStorage.setItem(KEY, JSON.stringify(draft))
    else localStorage.removeItem(KEY)
  } catch {
    // Private mode: the page just isn't kept.
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}

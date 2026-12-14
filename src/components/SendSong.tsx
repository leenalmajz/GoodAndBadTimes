import { useAction, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { MusicScene } from './MusicScene'
import { SongPlayer, type SongInfo } from './SongPlayer'

const MESSAGES = ['This one’s for you', 'Made me think of you', 'Listen with me', 'Turn it up', 'For the hard bits']
const MAX_NOTE = 140
const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)

const looksLikeSpotify = (text: string) => /spotify\.(com|link|app\.link)|spotify:/i.test(text)

export function SendSong({
  onBack,
  onOpenBuddies,
  sharedLink = '',
}: {
  onBack: () => void
  onOpenBuddies: () => void
  /** A link shared straight from Spotify into the app (Android share sheet). */
  sharedLink?: string
}) {
  const contacts = useQuery(api.postcards.contacts)
  const me = useQuery(api.users.me)
  const sentSongs = useQuery(api.songs.sent)
  const preview = useAction(api.songs.preview)
  const send = useAction(api.songs.send)
  const [chosenTo, setChosenTo] = useState<Id<'users'> | ''>('')
  const [link, setLink] = useState(sharedLink)
  const [found, setFound] = useState<{ link: string; song: SongInfo | null } | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)

  // Look the song up as soon as a Spotify link is pasted, to show it before sending.
  useEffect(() => {
    if (!looksLikeSpotify(link)) return
    let stale = false
    const t = window.setTimeout(() => {
      preview({ link })
        .then((song) => !stale && setFound({ link, song }))
        .catch(() => !stale && setFound({ link, song: null }))
    }, 300)
    return () => {
      stale = true
      window.clearTimeout(t)
    }
  }, [link, preview])

  if (contacts === undefined) return <main className="screen center muted">Loading…</main>

  if (contacts.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card center-text">
          <MusicScene size={180} animated={false} from={me?.character} />
          <h1>Send a song</h1>
          <p className="muted">Songs go to your buddies. Add a buddy first, or ask someone to add you.</p>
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
        <section className="card center-text song-sent">
          <MusicScene size={220} from={me?.character} to={contacts.find((c) => c.username === sentTo)?.character} />
          <h1>Song sent</h1>
          <p className="muted">{sentTo} will hear it the next time they open Purple Corn 🎵</p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSentTo(null)
              setLink('')
              setNote('')
            }}
          >
            Send another
          </button>
          <button type="button" className="link-button" onClick={onBack}>
            Done
          </button>
        </section>
      </main>
    )
  }

  const toId = chosenTo || (contacts.length === 1 ? contacts[0].userId : '')
  const toName = contacts.find((c) => c.userId === toId)?.username ?? ''
  const current = found?.link === link ? found : null
  const lookingUp = looksLikeSpotify(link) && !current
  const song = current?.song ?? null
  const notSpotify = link.trim() !== '' && (!looksLikeSpotify(link) || (current !== null && song === null))

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text) setLink(text.trim())
    } catch {
      setError('Couldn’t read the clipboard. Press and hold the box below, then Paste.')
    }
  }

  const submit = async () => {
    if (!toId || !song || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await send({ toId, link, note: note.trim() || undefined })
      if (!result.ok) {
        setError('That doesn’t look like a Spotify link. Copy it again from Spotify’s Share menu.')
        return
      }
      navigator.vibrate?.([40, 60, 120])
      setSentTo(toName)
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^.*Uncaught Error: /, '').split('\n')[0] : 'Could not send the song')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Send a song</h1>
        <p className="muted">Share a song from Spotify. They’ll get a notification, and you two will be listening together.</p>
      </section>

      {!song && (
        <section className="card song-howto">
          <h2>How to share from Spotify</h2>
          <ol>
            <li>Open Spotify and find the song (an album, playlist or podcast works too).</li>
            <li>
              Tap <strong>•••</strong> or <strong>Share</strong>, then <strong>Copy link</strong>.
            </li>
            <li>
              Come back here and tap <strong>Paste</strong>.
            </li>
          </ol>
          {isAndroid && (
            <p className="small">
              💡 Quicker: with Purple Corn installed, tap <strong>Share</strong> in Spotify and pick <strong>Purple Corn</strong>.
              The song comes straight here.
            </p>
          )}
          <a className="secondary" href="https://open.spotify.com" target="_blank" rel="noreferrer">
            Open Spotify
          </a>
        </section>
      )}

      <div className="field">
        Spotify link
        <div className="song-link-row">
          <input
            type="url"
            inputMode="url"
            value={link}
            placeholder="https://open.spotify.com/track/…"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setLink(e.target.value)}
          />
          <button type="button" className="small-button primary-small" onClick={() => void paste()}>
            Paste
          </button>
        </div>
        {lookingUp && <p className="muted small">Finding the song…</p>}
        {notSpotify && !lookingUp && (
          <p className="error small">That doesn’t look like a Spotify link. Copy it from Spotify’s Share menu.</p>
        )}
      </div>

      {song && (
        <section className="card center-text song-card">
          <SongPlayer song={song} compact />
          <button type="button" className="link-button" onClick={() => setLink('')}>
            Pick a different song
          </button>
        </section>
      )}

      {contacts.length > 1 && (
        <div className="field">
          Who is it for?
          <div className="chips">
            {contacts.map((c) => (
              <button
                key={c.userId}
                type="button"
                className="chip"
                aria-pressed={toId === c.userId}
                onClick={() => setChosenTo(c.userId)}
              >
                {c.username}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        Add a few words (optional)
        <div className="chips">
          {MESSAGES.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={note === m} onClick={() => setNote(note === m ? '' : m)}>
              {m}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={note}
          maxLength={MAX_NOTE}
          placeholder="Or write your own"
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {error && <p className="error">{error}</p>}
      <button type="button" className="primary" disabled={!toId || !song || busy} onClick={() => void submit()}>
        {busy ? 'Sending…' : !song ? 'Paste a Spotify link first' : toName ? `Send ${toName} this song 🎵` : 'Pick who it’s for'}
      </button>

      {sentSongs && sentSongs.length > 0 && (
        <section className="hug-history">
          <h2 className="chip-group-title">Recent songs</h2>
          <ul>
            {sentSongs.map((s) => (
              <li key={s._id}>
                <span>
                  {s.title ? `“${s.title}”` : 'A song'} to {s.toName}
                </span>
                <span className="muted">{s.heard ? 'Heard 🎧' : 'On its way'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { DeleteButton } from './DeleteButton'
import { MusicScene } from './MusicScene'
import { SongPlayer } from './SongPlayer'

/** Every song a buddy has sent you, to listen to again. */
export function Songs({ onBack }: { onBack: () => void }) {
  const songs = useQuery(api.songs.received)
  const me = useQuery(api.users.me)
  const remove = useMutation(api.songs.remove)
  const [openId, setOpenId] = useState<Id<'songs'> | null>(null)
  const [playing, setPlaying] = useState(false)
  const open = songs?.find((s) => s._id === openId)

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={open ? () => setOpenId(null) : onBack}>
        ← Back
      </button>
      {open ? (
        <section className="card center-text song-card">
          <p className="muted small">From {open.fromName}</p>
          <MusicScene key={open._id} size={220} dancing={playing} from={open.fromCharacter} to={me?.character} />
          {open.note && <p className="song-note">“{open.note}”</p>}
          <SongPlayer key={open._id} song={open} onPlayingChange={setPlaying} />
          <DeleteButton what="song" onDelete={() => remove({ songId: open._id })} />
        </section>
      ) : (
        <>
          <section>
            <h1>Songs</h1>
            <p className="muted">Songs your buddies sent you. Put one on and listen together.</p>
          </section>
          {songs === undefined ? (
            <p className="muted">Loading…</p>
          ) : songs.length === 0 ? (
            <section className="card center-text">
              <MusicScene size={180} animated={false} to={me?.character} />
              <p className="muted">No songs yet. When a buddy sends you one, it’ll be here.</p>
            </section>
          ) : (
            <ul className="song-list">
              {songs.map((s) => (
                <li key={s._id}>
                  <button type="button" className="song-row" onClick={() => setOpenId(s._id)}>
                    {s.imageUrl ? <img src={s.imageUrl} alt="" /> : <span className="song-row-art">🎵</span>}
                    <span>
                      <strong>{s.title ?? 'A song'}</strong>
                      <span className="muted small">From {s.fromName}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  )
}

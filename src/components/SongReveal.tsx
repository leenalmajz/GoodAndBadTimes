import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { MusicScene } from './MusicScene'
import { SongPlayer } from './SongPlayer'

type Song = FunctionReturnType<typeof api.songs.unseen>[number]

/** Full-screen "X sent you a song" the next time the app opens: the two of them listening together, and the song. */
export function SongReveal({ songs }: { songs: Song[] }) {
  const markSeen = useMutation(api.songs.markSeen)
  const me = useQuery(api.users.me)
  const [done, setDone] = useState<Id<'songs'>[]>([])
  // They sit still until the song plays, and bob along while it does.
  const [playing, setPlaying] = useState(false)

  const waiting = songs.filter((s) => !done.includes(s._id))
  const song = waiting[0]
  if (!song) return null
  const more = waiting.length - 1

  const finish = () => {
    setDone((d) => [...d, song._id])
    setPlaying(false)
    void markSeen({ songId: song._id }).catch(() => {})
  }

  return (
    <div className="gift-overlay song-overlay" role="dialog" aria-label={`${song.fromName} sent you a song`}>
      <p className="gift-overlay-title song-overlay-title">
        <strong>{song.fromName}</strong> sent you a song 🎵
      </p>
      <MusicScene key={song._id} size={300} dancing={playing} from={song.fromCharacter} to={me?.character} />
      {/* The scene plays first; the note, the song and Thank you fade in after it. */}
      <div key={`after-${song._id}`} className="song-after">
        {song.note && <p className="hug-note">“{song.note}”</p>}
        <SongPlayer song={song} onPlayingChange={setPlaying} />
        <div className="gift-overlay-actions">
          <button type="button" className="secondary" onClick={finish}>
            {more > 0 ? `Thank you 💜 (${more} more)` : 'Thank you 💜'}
          </button>
        </div>
      </div>
    </div>
  )
}

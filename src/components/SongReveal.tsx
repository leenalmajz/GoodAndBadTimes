import { useMutation } from 'convex/react'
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
  const [done, setDone] = useState<Id<'songs'>[]>([])

  const waiting = songs.filter((s) => !done.includes(s._id))
  const song = waiting[0]
  if (!song) return null
  const more = waiting.length - 1

  const finish = () => {
    setDone((d) => [...d, song._id])
    void markSeen({ songId: song._id }).catch(() => {})
  }

  return (
    <div className="gift-overlay song-overlay" role="dialog" aria-label={`${song.fromName} sent you a song`}>
      <p className="gift-overlay-title song-overlay-title">
        <strong>{song.fromName}</strong> sent you a song 🎵
      </p>
      <MusicScene key={song._id} size={200} />
      {song.note && <p className="hug-note">“{song.note}”</p>}
      <SongPlayer key={`p-${song._id}`} song={song} />
      <div className="gift-overlay-actions">
        <button type="button" className="secondary" onClick={finish}>
          {more > 0 ? `Thank you 💜 (${more} more)` : 'Thank you 💜'}
        </button>
        <p className="muted small center-text">You can listen again any time in Get support → Songs.</p>
      </div>
    </div>
  )
}

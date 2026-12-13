import { useState } from 'react'

export type SpotifyType = 'track' | 'album' | 'playlist' | 'episode'
export type SongInfo = { spotifyType: SpotifyType; spotifyId: string; title?: string; imageUrl?: string }

const spotifyUrl = (s: SongInfo) => `https://open.spotify.com/${s.spotifyType}/${s.spotifyId}`

/** Spotify's own player for the song, or just its cover and title when `compact`. */
export function SongPlayer({ song, compact = false }: { song: SongInfo; compact?: boolean }) {
  const [loaded, setLoaded] = useState(false)
  if (compact) {
    return (
      <div className="song-compact">
        {song.imageUrl ? <img src={song.imageUrl} alt="" /> : <span aria-hidden="true">🎵</span>}
        <strong>{song.title ?? 'Spotify song'}</strong>
      </div>
    )
  }
  const tall = song.spotifyType === 'album' || song.spotifyType === 'playlist'
  return (
    <div className="song-player">
      <iframe
        className={`spotify-embed${loaded ? ' loaded' : ''}`}
        title={song.title ? `Play ${song.title} on Spotify` : 'Spotify player'}
        src={`https://open.spotify.com/embed/${song.spotifyType}/${song.spotifyId}?utm_source=generator&theme=0`}
        height={tall ? 352 : 152}
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        onLoad={() => setLoaded(true)}
      />
      <a className="small spotify-open" href={spotifyUrl(song)} target="_blank" rel="noreferrer">
        Open in Spotify ↗
      </a>
    </div>
  )
}

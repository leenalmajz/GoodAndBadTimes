import { useState } from 'react'

export type SpotifyType = 'track' | 'album' | 'playlist' | 'episode'
export type SongInfo = { spotifyType: SpotifyType; spotifyId: string; title?: string; imageUrl?: string }

const spotifyUrl = (s: SongInfo) => `https://open.spotify.com/${s.spotifyType}/${s.spotifyId}`

/** A record that spins with the cover art as its label, and Spotify's own player under it. */
export function SongPlayer({ song, showEmbed = true }: { song: SongInfo; showEmbed?: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const tall = song.spotifyType === 'album' || song.spotifyType === 'playlist'
  return (
    <div className="song-player">
      <div className="vinyl-deck" aria-hidden="true">
        <div className="vinyl">
          <div className="vinyl-label">{song.imageUrl ? <img src={song.imageUrl} alt="" /> : <span>🎵</span>}</div>
        </div>
        <div className="tonearm" />
      </div>
      {song.title && <p className="song-title">{song.title}</p>}
      {showEmbed && (
        <iframe
          className={`spotify-embed${loaded ? ' loaded' : ''}`}
          title={song.title ? `Play ${song.title} on Spotify` : 'Spotify player'}
          src={`https://open.spotify.com/embed/${song.spotifyType}/${song.spotifyId}?utm_source=generator&theme=0`}
          height={tall ? 352 : 152}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
          onLoad={() => setLoaded(true)}
        />
      )}
      <a className="small spotify-open" href={spotifyUrl(song)} target="_blank" rel="noreferrer">
        Open in Spotify ↗
      </a>
    </div>
  )
}

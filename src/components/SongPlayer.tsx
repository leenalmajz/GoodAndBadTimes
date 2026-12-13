import { useEffect, useRef, useState } from 'react'
import { loadSpotifyApi } from '../lib/spotifyEmbed'

export type SpotifyType = 'track' | 'album' | 'playlist' | 'episode'
export type SongInfo = { spotifyType: SpotifyType; spotifyId: string; title?: string; imageUrl?: string }

const spotifyUrl = (s: SongInfo) => `https://open.spotify.com/${s.spotifyType}/${s.spotifyId}`

/**
 * Spotify's own player for the song, or just its cover and title when `compact`.
 * `onPlayingChange` hears when the song starts and stops, so the scene above can dance along.
 * If Spotify's player API can't load, it falls back to a plain embed and reports "playing" so the scene still moves.
 */
export function SongPlayer({
  song,
  compact = false,
  onPlayingChange,
}: {
  song: SongInfo
  compact?: boolean
  onPlayingChange?: (playing: boolean) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const tall = song.spotifyType === 'album' || song.spotifyType === 'playlist'
  const height = tall ? 352 : 152
  // Keep the latest callback without re-creating the player when it changes.
  const onChange = useRef(onPlayingChange)
  useEffect(() => {
    onChange.current = onPlayingChange
  })

  useEffect(() => {
    if (compact || !host.current) return
    const wrapper = host.current
    let cancelled = false
    let destroy = () => {}
    loadSpotifyApi()
      .then((api) => {
        if (cancelled) return
        // Spotify replaces this element with its iframe, so give it one React doesn't manage.
        const target = document.createElement('div')
        wrapper.appendChild(target)
        api.createController(
          target,
          { uri: `spotify:${song.spotifyType}:${song.spotifyId}`, width: '100%', height },
          (controller) => {
            if (cancelled) {
              controller.destroy()
              return
            }
            destroy = () => controller.destroy()
            controller.addListener('ready', () => setState('ready'))
            controller.addListener('playback_started', () => onChange.current?.(true))
            controller.addListener('playback_update', (e) => onChange.current?.(e.data?.isPaused === false))
          },
        )
      })
      .catch(() => {
        if (cancelled) return
        setState('fallback')
        onChange.current?.(true)
      })
    return () => {
      cancelled = true
      destroy()
      wrapper.replaceChildren()
      onChange.current?.(false)
    }
  }, [compact, song.spotifyType, song.spotifyId, height])

  if (compact) {
    return (
      <div className="song-compact">
        {song.imageUrl ? <img src={song.imageUrl} alt="" /> : <span aria-hidden="true">🎵</span>}
        <strong>{song.title ?? 'Spotify song'}</strong>
      </div>
    )
  }
  return (
    <div className="song-player">
      {state === 'fallback' ? (
        <iframe
          className="spotify-embed loaded"
          title={song.title ? `Play ${song.title} on Spotify` : 'Spotify player'}
          src={`https://open.spotify.com/embed/${song.spotifyType}/${song.spotifyId}?utm_source=generator&theme=0`}
          height={height}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
        />
      ) : (
        <div ref={host} className={`spotify-host${state === 'ready' ? ' loaded' : ''}`} style={{ minHeight: height }} />
      )}
      <a className="small spotify-open" href={spotifyUrl(song)} target="_blank" rel="noreferrer">
        Open in Spotify ↗
      </a>
    </div>
  )
}

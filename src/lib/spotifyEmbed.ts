/**
 * Spotify's iFrame API: their embedded player, plus events for play and pause.
 * https://developer.spotify.com/documentation/embeds/references/iframe-api
 */

export type PlaybackUpdate = { data: { isPaused: boolean; isBuffering?: boolean; position: number; duration: number } }

export type EmbedController = {
  addListener(event: 'ready' | 'playback_started', cb: () => void): void
  addListener(event: 'playback_update', cb: (e: PlaybackUpdate) => void): void
  destroy(): void
}

type IFrameAPI = {
  createController(
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number },
    callback: (controller: EmbedController) => void,
  ): void
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: IFrameAPI) => void
  }
}

let loading: Promise<IFrameAPI> | null = null

/** Loads the API script once. Rejects if it can't load (offline, blocked), so the caller can fall back. */
export function loadSpotifyApi(): Promise<IFrameAPI> {
  if (loading) return loading
  loading = new Promise<IFrameAPI>((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve
    const script = document.createElement('script')
    script.src = 'https://open.spotify.com/embed/iframe-api/v1'
    script.async = true
    script.onerror = () => {
      loading = null
      reject(new Error('Spotify player failed to load'))
    }
    document.body.appendChild(script)
    window.setTimeout(() => reject(new Error('Spotify player timed out')), 15000)
  })
  return loading
}

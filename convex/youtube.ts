// Shared by the Convex functions and the frontend (no Convex imports here).

const ID = /^[A-Za-z0-9_-]{11}$/

/** Extract the 11-character video id from any common YouTube URL, or null. */
export function parseYouTubeId(input: string): string | null {
  const text = input.trim()
  if (ID.test(text)) return text
  let url: URL
  try {
    url = new URL(text.startsWith('http') ? text : `https://${text}`)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
  let id: string | null = null
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v')
    else {
      const [, kind, value] = url.pathname.split('/')
      if (kind === 'shorts' || kind === 'embed' || kind === 'live' || kind === 'v') id = value ?? null
    }
  }
  return id && ID.test(id) ? id : null
}

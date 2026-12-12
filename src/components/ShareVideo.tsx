import { useAction, useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import { parseYouTubeId } from '../../convex/youtube'

const ERRORS = {
  INVALID_LINK: "That doesn't look like a YouTube link. Copy it from YouTube's Share button.",
  UNAVAILABLE: "That video can't be shown here. It may be private, removed, or not allowed to play outside YouTube.",
  ALREADY_SHARED: 'Someone already shared that one. Great minds!',
  TOO_MANY: "You've shared a lot today. Thank you! Try again tomorrow.",
} as const

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`

export function ShareVideo({ onBack }: { onBack: () => void }) {
  const share = useAction(api.videos.share)
  const remove = useMutation(api.videos.remove)
  const mine = useQuery(api.videos.mine)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const previewId = parseYouTubeId(url)

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section className="card">
        <h1>Send a funny video</h1>
        <p className="muted small">
          Paste a YouTube link. <strong>Everyone using the app will see it</strong> in their funny videos, so pick
          something kind that would make anyone laugh.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setMessage(null)
            try {
              const result = await share({ url })
              if (result.ok) {
                setMessage({ kind: 'ok', text: `Shared “${result.title}”. Thank you for spreading some joy 💜` })
                setUrl('')
              } else {
                setMessage({ kind: 'error', text: ERRORS[result.reason] })
              }
            } catch {
              setMessage({ kind: 'error', text: "Couldn't share it. Check your connection and try again." })
            } finally {
              setBusy(false)
            }
          }}
        >
          <label className="field">
            <span>YouTube link</span>
            <input
              type="url"
              inputMode="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://youtube.com/shorts/…"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          {previewId && <img className="video-preview" src={thumb(previewId)} alt="Video preview" />}
          {message && <p className={message.kind === 'error' ? 'error small' : 'small'}>{message.text}</p>}
          <button type="submit" className="primary" disabled={busy || !url.trim()}>
            {busy ? 'Checking the video…' : 'Share video'}
          </button>
        </form>
      </section>

      {mine && mine.length > 0 && (
        <section className="card">
          <h2>Videos you've shared</h2>
          <ul className="people">
            {mine.map((v) => (
              <li key={v._id}>
                <img className="video-thumb" src={thumb(v.youtubeId)} alt="" />
                <span className="video-title">{v.title}</span>
                <button
                  type="button"
                  className="small-button"
                  onClick={() => {
                    if (confirm('Remove this video for everyone?')) void remove({ videoId: v._id })
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}

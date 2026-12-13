import { useMutation, useQuery } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'

const PROMPTS = [
  'What do you love most about them?',
  'A memory with them that always makes you smile',
  "Remind them of a time they got through something hard",
  'What would you tell them on their worst day?',
  'Three things you admire about them',
  'Something silly only the two of you get',
  'What are you looking forward to doing together?',
  'How do they make your life better?',
  "Tell them it's okay to not be okay",
  "Something they did that you're proud of",
]
const MAX_RECORD_SECONDS = 120
const MAX_FILE_BYTES = 60 * 1024 * 1024

type Clip = { blob: Blob; url: string; type: string }
type Stage = 'setup' | 'recording' | 'preview' | 'sent'

function pickMimeType(): string | undefined {
  const types = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
  return types.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t))
}

/** POST with upload progress (fetch can't report it). */
function upload(url: string, blob: Blob, type: string, onProgress: (p: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('Content-Type', type)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve((JSON.parse(xhr.responseText) as { storageId: string }).storageId)
        } catch {
          reject(new Error('upload'))
        }
      } else reject(new Error('upload'))
    }
    xhr.onerror = () => reject(new Error('upload'))
    xhr.send(blob)
  })
}

export function SendVideoMessage({ onBack, onOpenBuddies }: { onBack: () => void; onOpenBuddies: () => void }) {
  const contacts = useQuery(api.postcards.contacts)
  const generateUploadUrl = useMutation(api.videoMessages.generateUploadUrl)
  const send = useMutation(api.videoMessages.send)

  const [chosenTo, setToId] = useState<Id<'users'> | ''>('')
  const [promptIndex, setPromptIndex] = useState(() => Math.floor(Math.random() * PROMPTS.length))
  const [usedPrompt, setUsedPrompt] = useState<string | undefined>(undefined)
  const [stage, setStage] = useState<Stage>('setup')
  const [clip, setClip] = useState<Clip | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const liveRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const toId = chosenTo || (contacts?.length === 1 ? contacts[0].userId : '')
  const toName = contacts?.find((c) => c.userId === toId)?.username ?? '…'
  const prompt = PROMPTS[promptIndex]
  const nextPrompt = () => {
    const next = (promptIndex + 1) % PROMPTS.length
    setPromptIndex(next)
    // While recording, remember the prompt they're answering.
    if (stage === 'recording') setUsedPrompt(PROMPTS[next])
  }

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  // Release the camera and the preview URL when leaving.
  useEffect(() => () => stopCamera(), [])
  useEffect(() => () => {
    if (clip) URL.revokeObjectURL(clip.url)
  }, [clip])

  // Show the live camera once the recording screen (and its <video>) is on screen.
  useEffect(() => {
    if (stage === 'recording' && liveRef.current && streamRef.current) {
      liveRef.current.srcObject = streamRef.current
    }
  }, [stage])

  // Recording timer.
  useEffect(() => {
    if (stage !== 'recording') return
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [stage])

  // Stop automatically at the time limit.
  useEffect(() => {
    if (stage === 'recording' && seconds >= MAX_RECORD_SECONDS && recorderRef.current?.state === 'recording') {
      recorderRef.current.stop()
    }
  }, [stage, seconds])

  const startRecording = async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError("This browser can't record video. Use “Choose a video” instead.")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } },
        audio: true,
      })
      streamRef.current = stream
      const mimeType = pickMimeType()
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_200_000 })
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data)
      recorder.onstop = () => {
        stopCamera()
        const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0]
        const blob = new Blob(chunks, { type })
        setClip({ blob, url: URL.createObjectURL(blob), type })
        setStage('preview')
      }
      recorderRef.current = recorder
      setUsedPrompt(prompt)
      setSeconds(0)
      setStage('recording')
      recorder.start(1000)
    } catch {
      stopCamera()
      setError('Camera or microphone access was blocked. Allow it in your phone settings, or choose a video instead.')
    }
  }

  const reset = () => {
    setClip(null)
    setProgress(null)
    setError(null)
    setStage('setup')
  }

  if (contacts === undefined) return <main className="screen center muted">Loading…</main>

  if (contacts.length === 0) {
    return (
      <main className="screen checkin">
        <button type="button" className="link-button back" onClick={onBack}>
          ← Back
        </button>
        <section className="card">
          <h1>Who's it for?</h1>
          <p className="muted">Video messages go to your buddies. Add a buddy first, or ask someone to add you.</p>
          <button type="button" className="primary" onClick={onOpenBuddies}>
            Go to Buddies
          </button>
        </section>
      </main>
    )
  }

  if (stage === 'recording') {
    const left = MAX_RECORD_SECONDS - seconds
    return (
      <div className="record-screen">
        <video ref={liveRef} className="record-live" autoPlay muted playsInline />
        <div className="record-prompt">
          <span>{prompt}</span>
          <button type="button" className="record-shuffle" onClick={nextPrompt}>
            Another prompt ↻
          </button>
        </div>
        <div className="record-bottom">
          <span className="record-timer">
            <span className="rec-dot" /> {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left
          </span>
          <button type="button" className="record-stop" onClick={() => recorderRef.current?.stop()} aria-label="Stop recording">
            <span />
          </button>
        </div>
      </div>
    )
  }

  if (stage === 'sent') {
    return (
      <main className="screen checkin">
        <section className="card center-text">
          <p className="feed-emoji">🎬</p>
          <h1>Sent to {toName}</h1>
          <p className="muted">Only {toName} can watch it. It'll wait for them for when they need it most.</p>
        </section>
        <button type="button" className="primary" onClick={reset}>
          Record another
        </button>
        <button type="button" className="secondary" onClick={onBack}>
          Done
        </button>
      </main>
    )
  }

  if (stage === 'preview' && clip) {
    return (
      <main className="screen checkin">
        <section>
          <h1>How does it look?</h1>
          <p className="muted small">Only {toName} will be able to watch this.</p>
        </section>
        <video className="clip-preview" src={clip.url} controls playsInline />
        {progress !== null && (
          <div className="progress" aria-label="Upload progress">
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        )}
        {error && <p className="error small">{error}</p>}
        <button
          type="button"
          className="primary"
          disabled={progress !== null || toId === ''}
          onClick={async () => {
            if (toId === '') return
            setError(null)
            setProgress(0)
            try {
              const uploadUrl = await generateUploadUrl()
              const storageId = await upload(uploadUrl, clip.blob, clip.type, setProgress)
              await send({ toId, videoId: storageId as Id<'_storage'>, prompt: usedPrompt })
              setStage('sent')
            } catch {
              setError("Couldn't send the video. Check your connection and try again.")
            } finally {
              setProgress(null)
            }
          }}
        >
          {progress !== null ? `Sending… ${Math.round(progress * 100)}%` : `Send to ${toName}`}
        </button>
        <button type="button" className="secondary" onClick={reset} disabled={progress !== null}>
          Start over
        </button>
      </main>
    )
  }

  return (
    <main className="screen checkin">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>Video message</h1>
        <p className="muted small">Only the buddy you pick can watch it. It's saved for their hardest moments.</p>
      </section>

      <label className="field">
        <span>To</span>
        <select value={toId} onChange={(e) => setToId(e.target.value as Id<'users'>)}>
          <option value="" disabled>
            Choose a buddy
          </option>
          {contacts.map((c) => (
            <option key={c.userId} value={c.userId}>
              {c.username}
            </option>
          ))}
        </select>
      </label>

      <section className="card prompt-card">
        <span className="prompt-label">Not sure what to say? Try this:</span>
        <p className="prompt-text">“{prompt}”</p>
        <button type="button" className="link-button" onClick={nextPrompt}>
          Another prompt ↻
        </button>
      </section>

      {error && <p className="error small">{error}</p>}
      <button type="button" className="primary" disabled={toId === ''} onClick={() => void startRecording()}>
        🎥 Record now
      </button>
      <button type="button" className="secondary" disabled={toId === ''} onClick={() => fileRef.current?.click()}>
        📁 Choose a video
      </button>
      <p className="muted small center-text">Up to 2 minutes when recording here · videos up to 60 MB</p>
      <input
        ref={fileRef}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (file.size > MAX_FILE_BYTES) {
            setError('That video is too big (over 60 MB). Try a shorter one, or record it here.')
            return
          }
          setError(null)
          setUsedPrompt(undefined)
          setClip({ blob: file, url: URL.createObjectURL(file), type: file.type || 'video/mp4' })
          setStage('preview')
        }}
      />
    </main>
  )
}

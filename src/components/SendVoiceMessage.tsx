import { useConvex, useMutation, useQuery } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { SEALED_TYPE, sealFile, sealJson } from '../lib/seal'

const PROMPTS = [
  'What do you love most about them?',
  'A memory with them that always makes you smile',
  'Remind them of a time they got through something hard',
  'What would you tell them on their worst day?',
  'Three things you admire about them',
  'Something silly only the two of you get',
  'What are you looking forward to doing together?',
  'How do they make your life better?',
  "Tell them it's okay to not be okay",
  "Something they did that you're proud of",
  'Sing them a little bit of “your” song',
  'Describe your favourite thing about their voice or laugh',
]
const MAX_RECORD_SECONDS = 180
const MAX_FILE_BYTES = 25 * 1024 * 1024
const BARS = 24

type Clip = { blob: Blob; url: string; type: string }
type Stage = 'setup' | 'recording' | 'preview' | 'sent'

// mp4/AAC first: it plays everywhere, including iPhones.
function pickMimeType(): string | undefined {
  const types = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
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

export function SendVoiceMessage({ onBack, onOpenBuddies }: { onBack: () => void; onOpenBuddies: () => void }) {
  const convex = useConvex()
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

  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const barsRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const toId = chosenTo || (contacts?.length === 1 ? contacts[0].userId : '')
  const toName = contacts?.find((c) => c.userId === toId)?.username ?? '…'
  const prompt = PROMPTS[promptIndex]
  const nextPrompt = () => {
    const next = (promptIndex + 1) % PROMPTS.length
    setPromptIndex(next)
    if (stage === 'recording') setUsedPrompt(PROMPTS[next])
  }

  const stopMic = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    void audioCtxRef.current?.close().catch(() => {})
    audioCtxRef.current = null
    analyserRef.current = null
  }

  useEffect(() => () => stopMic(), [])
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url)
    },
    [clip],
  )

  // Timer.
  useEffect(() => {
    if (stage !== 'recording') return
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [stage])

  // Stop at the time limit.
  useEffect(() => {
    if (stage === 'recording' && seconds >= MAX_RECORD_SECONDS && recorderRef.current?.state === 'recording') {
      recorderRef.current.stop()
    }
  }, [stage, seconds])

  // Live sound bars that follow your voice (drawn straight to the DOM, no re-renders).
  useEffect(() => {
    if (stage !== 'recording') return
    let raf = 0
    const data = new Uint8Array(256)
    const draw = () => {
      const analyser = analyserRef.current
      const bars = barsRef.current
      if (analyser && bars) {
        analyser.getByteFrequencyData(data)
        const step = Math.floor(data.length / 2 / BARS)
        for (let i = 0; i < bars.children.length; i++) {
          const v = data[i * step + 2] / 255
          ;(bars.children[i] as HTMLElement).style.transform = `scaleY(${0.12 + v * 0.88})`
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [stage])

  const startRecording = async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError("This browser can't record audio. Use “Choose an audio file” instead.")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      streamRef.current = stream
      try {
        const ctx = new AudioContext()
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        ctx.createMediaStreamSource(stream).connect(analyser)
        audioCtxRef.current = ctx
        analyserRef.current = analyser
      } catch {
        // Bars are decoration; recording still works without them.
      }
      const mimeType = pickMimeType()
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 96_000 })
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data)
      recorder.onstop = () => {
        stopMic()
        const type = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0]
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
      stopMic()
      setError('Microphone access was blocked. Allow it in your phone settings, or choose an audio file instead.')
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
          <p className="muted">Voice messages go to your buddies. Add a buddy first, or ask someone to add you.</p>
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
      <main className="screen checkin voice-recording">
        <section className="card prompt-card">
          <span className="prompt-label">You're answering:</span>
          <p className="prompt-text">“{prompt}”</p>
          <button type="button" className="link-button" onClick={nextPrompt}>
            Another prompt ↻
          </button>
        </section>
        <div className="voice-mic" aria-hidden="true">
          <span className="voice-mic-ring" />
          <span className="voice-mic-icon">🎙️</span>
        </div>
        <div className="voice-bars" ref={barsRef} aria-hidden="true">
          {Array.from({ length: BARS }, (_, i) => (
            <span key={i} />
          ))}
        </div>
        <p className="voice-timer">
          <span className="rec-dot" /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          <span className="muted small">
            {' '}
            · {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left
          </span>
        </p>
        <button
          type="button"
          className="record-stop voice-stop"
          onClick={() => recorderRef.current?.stop()}
          aria-label="Stop recording"
        >
          <span />
        </button>
      </main>
    )
  }

  if (stage === 'sent') {
    return (
      <main className="screen checkin">
        <section className="card center-text">
          <p className="feed-emoji">📼</p>
          <h1>Sent to {toName}</h1>
          <p className="muted">Only {toName} can listen to it. It'll wait for them for when they need it most.</p>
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
          <h1>Have a listen</h1>
          <p className="muted small">Only {toName} will be able to hear this.</p>
        </section>
        {usedPrompt && <p className="muted center-text">“{usedPrompt}”</p>}
        <audio className="voice-preview" src={clip.url} controls />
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
              // Locked for them, if they've turned their lock on.
              const publicKey = await convex.query(api.locks.keyFor, { userId: toId })
              const file = publicKey ? await sealFile(publicKey, clip.blob, clip.type) : clip.blob
              const storageId = await upload(uploadUrl, file, publicKey ? SEALED_TYPE : clip.type, setProgress)
              await send({
                toId,
                audioId: storageId as Id<'_storage'>,
                ...(publicKey ? { sealed: await sealJson(publicKey, { prompt: usedPrompt }) } : { prompt: usedPrompt }),
              })
              setStage('sent')
            } catch {
              setError("Couldn't send it. Check your connection and try again.")
            } finally {
              setProgress(null)
            }
          }}
        >
          {progress !== null ? `Sending… ${Math.round(progress * 100)}%` : `Send to ${toName}`}
        </button>
        <button type="button" className="secondary" onClick={reset} disabled={progress !== null}>
          Record again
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
        <h1>Voice message</h1>
        <p className="muted small">Only the buddy you pick can listen. It's saved for their hardest moments.</p>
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
      <button type="button" className="voice-record-button" disabled={toId === ''} onClick={() => void startRecording()}>
        <span className="voice-record-dot" aria-hidden="true">
          🎙️
        </span>
        Tap to record
      </button>
      <button type="button" className="secondary" disabled={toId === ''} onClick={() => fileRef.current?.click()}>
        📁 Choose an audio file
      </button>
      <p className="muted small center-text">Up to 3 minutes when recording here · files up to 25 MB</p>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (file.size > MAX_FILE_BYTES) {
            setError('That file is too big (over 25 MB). Try a shorter one, or record it here.')
            return
          }
          setError(null)
          setUsedPrompt(undefined)
          setClip({ blob: file, url: URL.createObjectURL(file), type: file.type || 'audio/mp4' })
          setStage('preview')
        }}
      />
    </main>
  )
}

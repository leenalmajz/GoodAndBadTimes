import { useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { TaskId } from '../../convex/groundingTasks'
import { Sticker } from './Sticker'

type Props = { onFinish: () => void }

const shuffle = <T,>(list: T[]) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function GroundingTask({ id, onFinish }: { id: TaskId } & Props) {
  switch (id) {
    case 'check-facts':
      return <CheckFacts onFinish={onFinish} />
    case 'both-and':
      return <BothAnd onFinish={onFinish} />
    case 'wise-mind':
      return <WiseMind onFinish={onFinish} />
    case 'tiny-tasks':
      return <TinyTasks onFinish={onFinish} />
    case 'senses':
      return <Senses onFinish={onFinish} />
    case 'opposite-action':
      return <OppositeAction onFinish={onFinish} />
    case 'tipp':
      return <Tipp onFinish={onFinish} />
    case 'categories':
      return <Categories onFinish={onFinish} />
  }
}

function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div className="g-progress" aria-label={`Step ${step + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i <= step ? 'on' : undefined} />
      ))}
    </div>
  )
}

const PRIVATE = <p className="muted small g-private">Nothing you type here is saved.</p>

/* ---------- Splitting ---------- */

const FACT_STEPS = [
  { q: 'What actually happened?', hint: 'Only what a camera would have recorded. No guesses about why.', ph: 'They didn’t answer my message for 3 hours…' },
  { q: 'What story am I telling myself about it?', hint: 'The meaning your feelings added.', ph: 'They don’t care about me. They’re going to leave…' },
  { q: 'What else could explain it?', hint: 'Try to find at least two other possibilities.', ph: 'They were busy at work. Their phone died…' },
]

function CheckFacts({ onFinish }: Props) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState(['', '', ''])
  const [fits, setFits] = useState<'yes' | 'no' | null>(null)
  const total = FACT_STEPS.length + 1

  if (step < FACT_STEPS.length) {
    const s = FACT_STEPS[step]
    return (
      <div className="g-task">
        <Progress step={step} total={total} />
        <h2>{s.q}</h2>
        <p className="muted">{s.hint}</p>
        <textarea
          className="g-textarea"
          value={answers[step]}
          onChange={(e) => setAnswers((a) => a.map((v, i) => (i === step ? e.target.value : v)))}
          placeholder={s.ph}
          aria-label={s.q}
        />
        {PRIVATE}
        <div className="g-actions">
          {step > 0 && (
            <button type="button" className="secondary" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="button" className="primary" onClick={() => setStep(step + 1)}>
            Next
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="g-task">
      <Progress step={step} total={total} />
      <h2>Does the size of my reaction fit the facts?</h2>
      {answers[0].trim() && <blockquote className="g-quote">{answers[0].trim()}</blockquote>}
      <div className="g-choices">
        <button type="button" className="g-choice" aria-pressed={fits === 'yes'} onClick={() => setFits('yes')}>
          Yes, it fits
        </button>
        <button type="button" className="g-choice" aria-pressed={fits === 'no'} onClick={() => setFits('no')}>
          Not fully
        </button>
      </div>
      {fits === 'yes' && (
        <p className="g-message">
          Then your feeling makes sense. Let it be here. You still get to choose what you do with it, slowly and kindly.
        </p>
      )}
      {fits === 'no' && (
        <p className="g-message">
          That’s a brave thing to notice. Try turning the volume down one notch: what would a reaction the right size look like?
          Wait before you send or say anything.
        </p>
      )}
      <div className="g-actions">
        <button type="button" className="secondary" onClick={() => setStep(step - 1)}>
          Back
        </button>
        <button type="button" className="primary" disabled={!fits} onClick={onFinish}>
          Finish
        </button>
      </div>
    </div>
  )
}

const AND_IDEAS_OTHER = [
  'they have been kind to me before',
  'I care about them',
  'they are a whole person, not just this moment',
  'one bad moment doesn’t erase the good ones',
]
const AND_IDEAS_ME = [
  'I am more than my worst moment',
  'I am trying, and that counts',
  'people care about me even when I can’t feel it',
  'this feeling will pass, even if I can’t believe it yet',
]

function BothAnd({ onFinish }: Props) {
  const memories = useQuery(api.grounding.memories)
  const [step, setStep] = useState(0)
  const [who, setWho] = useState('')
  const [feel, setFeel] = useState('')
  const [also, setAlso] = useState('')
  const [memory, setMemory] = useState(0)
  const isMe = /^(me|myself|i)$/i.test(who.trim())
  const name = who.trim() || 'them'
  const hasMemories = (memories?.length ?? 0) > 0
  const total = hasMemories ? 3 : 2

  if (step === 0) {
    return (
      <div className="g-task">
        <Progress step={0} total={total} />
        <h2>Who are you splitting on?</h2>
        <p className="muted">A name, or “me” if it’s yourself.</p>
        <input className="g-input" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Their name, or me" aria-label="Who" />
        <label className="g-label">
          Right now I feel…
          <input className="g-input" value={feel} onChange={(e) => setFeel(e.target.value)} placeholder="furious, betrayed, disgusted…" />
        </label>
        {PRIVATE}
        <div className="g-actions">
          <button type="button" className="primary" disabled={!feel.trim()} onClick={() => setStep(1)}>
            Next
          </button>
        </div>
      </div>
    )
  }

  if (step === 1) {
    const ideas = isMe ? AND_IDEAS_ME : AND_IDEAS_OTHER
    return (
      <div className="g-task">
        <Progress step={1} total={total} />
        <h2>And what else is true?</h2>
        <p className="muted">Both can be real at the same time. Pick one or write your own.</p>
        <div className="chips">
          {ideas.map((idea) => (
            <button key={idea} type="button" className="chip" aria-pressed={also === idea} onClick={() => setAlso(idea)}>
              {idea}
            </button>
          ))}
        </div>
        <input className="g-input" value={also} onChange={(e) => setAlso(e.target.value)} placeholder="…and it’s also true that" aria-label="Also true" />
        {also.trim() && (
          <p className="g-both">
            I feel <strong>{feel.trim()}</strong> {isMe ? 'about myself' : <>about {name}</>},<br />
            <em>and</em> {also.trim()}.
          </p>
        )}
        <div className="g-actions">
          <button type="button" className="secondary" onClick={() => setStep(0)}>
            Back
          </button>
          <button type="button" className="primary" disabled={!also.trim()} onClick={() => (hasMemories ? setStep(2) : onFinish())}>
            {hasMemories ? 'Next' : 'Finish'}
          </button>
        </div>
      </div>
    )
  }

  const m = memories?.[memory % (memories?.length || 1)]
  return (
    <div className="g-task">
      <Progress step={2} total={total} />
      <h2>Something else that’s true</h2>
      <p className="muted">Kind words someone sent you, from a time the feelings were quieter.</p>
      {m && (
        <figure className="g-memory">
          {m.drawingUrl && <img src={m.drawingUrl} alt={`Drawing from ${m.fromName}`} />}
          {m.message && <blockquote>{m.message}</blockquote>}
          <figcaption>💌 from {m.fromName}</figcaption>
        </figure>
      )}
      <div className="g-actions">
        {(memories?.length ?? 0) > 1 && (
          <button type="button" className="secondary" onClick={() => setMemory((n) => n + 1)}>
            Another one
          </button>
        )}
        <button type="button" className="primary" onClick={onFinish}>
          Finish
        </button>
      </div>
    </div>
  )
}

function WiseMind({ onFinish }: Props) {
  const [step, setStep] = useState(0)
  const [where, setWhere] = useState(25)
  const [emotion, setEmotion] = useState('')
  const [reason, setReason] = useState('')
  const [wise, setWise] = useState('')

  const steps = [
    {
      title: 'Where is your mind right now?',
      body: (
        <>
          <div className="g-mind-scale">
            <span>🔥 Emotion mind</span>
            <span>🧊 Reason mind</span>
          </div>
          <input type="range" min={0} max={100} value={where} onChange={(e) => setWhere(Number(e.target.value))} aria-label="Emotion mind to reason mind" className="g-range" />
          <p className="muted small center-text">
            {where < 35 ? 'Mostly feelings right now. That’s okay.' : where > 65 ? 'Mostly logic right now.' : 'Somewhere near the middle.'}
          </p>
        </>
      ),
    },
    {
      title: '🔥 What does emotion mind say?',
      body: <textarea className="g-textarea" value={emotion} onChange={(e) => setEmotion(e.target.value)} placeholder="Let it all out. It’s allowed here." aria-label="Emotion mind" />,
    },
    {
      title: '🧊 What does reason mind say?',
      body: <textarea className="g-textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Just the cool, logical view." aria-label="Reason mind" />,
    },
    {
      title: '🦉 What would wise mind say?',
      body: (
        <>
          <p className="muted">The place where both are heard. It often feels quiet and certain, like a deep breath.</p>
          <textarea className="g-textarea" value={wise} onChange={(e) => setWise(e.target.value)} placeholder="What I really need right now is…" aria-label="Wise mind" />
        </>
      ),
    },
  ]
  const s = steps[step]
  const last = step === steps.length - 1
  return (
    <div className="g-task">
      <Progress step={step} total={steps.length} />
      <h2>{s.title}</h2>
      {s.body}
      {step > 0 && PRIVATE}
      <div className="g-actions">
        {step > 0 && (
          <button type="button" className="secondary" onClick={() => setStep(step - 1)}>
            Back
          </button>
        )}
        <button type="button" className="primary" onClick={() => (last ? onFinish() : setStep(step + 1))}>
          {last ? 'Finish' : 'Next'}
        </button>
      </div>
    </div>
  )
}

/* ---------- Empty / numb ---------- */

const TINY_TASKS = [
  '💧 Drink a glass of water',
  '🧼 Wash your face with cool water',
  '🧦 Put on clean, cosy socks',
  '🍎 Eat something small, even a few bites',
  '🪟 Open a window and breathe the air for a moment',
  '🛏️ Sit up, or move to a different spot',
  '🎵 Put on one song you used to love',
  '💬 Text someone just “hi”',
  '🦷 Brush your teeth',
  '🧴 Put lotion on your hands, slowly',
  '🌿 Step outside, even just to the door',
  '🧺 Put three things back where they belong',
  '🚿 Take a shower, or just rinse your hands and arms',
  '🐾 Stretch your arms up high, then let them drop',
]

function TinyTasks({ onFinish }: Props) {
  const [tasks] = useState(() => shuffle(TINY_TASKS))
  const [i, setI] = useState(0)
  const [done, setDone] = useState(0)
  const [cheer, setCheer] = useState(false)
  const task = tasks[i % tasks.length]

  return (
    <div className="g-task">
      <h2>Just this one thing</h2>
      <p className="muted">Small enough to win. Skip anything that isn’t possible right now.</p>
      {cheer ? (
        <div className="g-cheer" aria-live="polite">
          <Sticker id="proud" size={96} />
          <p>That counts. Proud of you 💜</p>
        </div>
      ) : (
        <p className="g-tiny">{task}</p>
      )}
      <p className="muted small center-text">{done === 0 ? 'Nothing done yet, and that’s okay' : `${done} done so far`}</p>
      <div className="g-actions">
        <button
          type="button"
          className="secondary"
          disabled={cheer}
          onClick={() => setI(i + 1)}
        >
          Not now
        </button>
        <button
          type="button"
          className="primary"
          disabled={cheer}
          onClick={() => {
            navigator.vibrate?.(30)
            setDone(done + 1)
            setCheer(true)
            window.setTimeout(() => {
              setCheer(false)
              setI((n) => n + 1)
            }, 1600)
          }}
        >
          Done ✓
        </button>
      </div>
      <button type="button" className="link-button g-finish" onClick={onFinish}>
        I’m finished
      </button>
    </div>
  )
}

const SENSES = [
  { n: 5, emoji: '👀', verb: 'see', hint: 'Look slowly around you. Name each thing in your head.' },
  { n: 4, emoji: '🖐️', verb: 'can touch', hint: 'Feel the texture: your sleeve, the table, the floor under your feet.' },
  { n: 3, emoji: '👂', verb: 'hear', hint: 'Near and far. Traffic, a fridge, your own breath.' },
  { n: 2, emoji: '👃', verb: 'smell', hint: 'Can’t smell anything? Name two smells you like.' },
  { n: 1, emoji: '👅', verb: 'taste', hint: 'Or take a sip of something and really taste it.' },
]

function Senses({ onFinish }: Props) {
  const [step, setStep] = useState(0)
  const [taps, setTaps] = useState(0)

  if (step >= SENSES.length) {
    return (
      <div className="g-task center-text">
        <p className="g-big-emoji">🌱</p>
        <h2>You’re here</h2>
        <p className="g-message">In this room, in this moment, in your body. Take one slow breath before you go on.</p>
        <div className="g-actions">
          <button type="button" className="primary" onClick={onFinish}>
            Finish
          </button>
        </div>
      </div>
    )
  }

  const s = SENSES[step]
  return (
    <div className="g-task center-text">
      <Progress step={step} total={SENSES.length} />
      <p className="g-big-emoji">{s.emoji}</p>
      <h2>
        {s.n} {s.n === 1 ? 'thing' : 'things'} you {s.verb}
      </h2>
      <p className="muted">{s.hint}</p>
      <p className="muted small">Tap a circle for each one you notice</p>
      <div className="g-dots">
        {Array.from({ length: s.n }, (_, i) => (
          <button
            key={`${step}-${i}`}
            type="button"
            className="g-dot"
            aria-pressed={i < taps}
            aria-label={`Thing ${i + 1}`}
            disabled={i !== taps}
            onClick={() => {
              navigator.vibrate?.(15)
              const next = taps + 1
              setTaps(next)
              if (next === s.n) {
                window.setTimeout(() => {
                  setTaps(0)
                  setStep((n) => n + 1)
                }, 600)
              }
            }}
          >
            {i < taps ? '✓' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}

const URGES: { urge: string; opposite: string; serious?: boolean }[] = [
  { urge: 'Hide in bed', opposite: 'Sit up, open the curtains or a window, and let some light in. Just for two minutes.' },
  { urge: 'Pull away from everyone', opposite: 'Send one person one small message. “Hi” or an emoji is enough.' },
  { urge: 'Scroll for hours', opposite: 'Put the phone face down for five minutes and do one thing with your hands.' },
  { urge: 'Lash out', opposite: 'Step away, unclench your jaw and hands, and speak softly if you speak at all.' },
  { urge: 'Not eat', opposite: 'Eat something small and easy: toast, fruit, a few crackers.' },
  { urge: 'Stay in dirty clothes', opposite: 'Change into one fresh thing. A clean t-shirt is enough.' },
  { urge: 'Give up on everything', opposite: 'Choose one tiny thing you can finish in five minutes, and finish it.' },
  {
    urge: 'Hurt myself',
    serious: true,
    opposite:
      'That urge is serious, and you deserve support right now. Hold the purple corn in the corner to alert your buddy. Put distance between you and anything you could use, hold something ice cold, and go where other people are if you can.',
  },
]

function OppositeAction({ onFinish }: Props) {
  const [picked, setPicked] = useState<number | null>(null)
  const u = picked === null ? null : URGES[picked]
  return (
    <div className="g-task">
      <h2>What does the feeling want you to do?</h2>
      <div className="chips">
        {URGES.map((x, i) => (
          <button key={x.urge} type="button" className="chip" aria-pressed={picked === i} onClick={() => setPicked(i)}>
            {x.urge}
          </button>
        ))}
      </div>
      {u && (
        <div className={`g-opposite${u.serious ? ' serious' : ''}`} aria-live="polite">
          <p className="g-opposite-label">{u.serious ? 'Please do this now' : 'Try the opposite, just a little'}</p>
          <p>{u.opposite}</p>
        </div>
      )}
      <div className="g-actions">
        <button type="button" className="primary" disabled={!u} onClick={onFinish}>
          {u?.serious ? 'Okay' : 'I’ll try it'}
        </button>
      </div>
    </div>
  )
}

/* ---------- Too much ---------- */

function Timer({ seconds }: { seconds: number }) {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (endsAt === null) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [endsAt])
  const left = endsAt === null ? seconds : Math.max(0, Math.ceil((endsAt - now) / 1000))
  const finished = endsAt !== null && left === 0
  const pct = endsAt === null ? 0 : ((seconds - left) / seconds) * 100
  return (
    <button
      type="button"
      className={`g-timer${finished ? ' finished' : ''}`}
      style={{ background: `conic-gradient(var(--purple) ${pct}%, var(--purple-soft) 0)` }}
      disabled={endsAt !== null && !finished}
      onClick={() => {
        const t = Date.now()
        setNow(t)
        setEndsAt(t + seconds * 1000)
      }}
    >
      <span>{finished ? '✓' : endsAt === null ? 'Start' : left}</span>
      {!finished && endsAt === null && <small>{seconds}s</small>}
    </button>
  )
}

const TIPP_STEPS = [
  {
    emoji: '🧊',
    title: 'Cold',
    body: 'Splash cold water on your face, or hold an ice cube or something cold against your face and wrists. Cold slows your heartbeat down.',
    seconds: 30,
  },
  {
    emoji: '🏃',
    title: 'Move hard',
    body: 'Jumping jacks, running on the spot, fast stairs. Move as hard as you safely can and let the energy out.',
    seconds: 60,
  },
  {
    emoji: '✊',
    title: 'Squeeze and let go',
    body: 'Squeeze your fists, shoulders and face as tight as you can while you breathe in. Hold… then let everything drop as you breathe out. Repeat three times.',
    seconds: 30,
  },
]

function Tipp({ onFinish }: Props) {
  const [step, setStep] = useState(0)
  const s = TIPP_STEPS[step]
  const last = step === TIPP_STEPS.length - 1
  return (
    <div className="g-task center-text">
      <Progress step={step} total={TIPP_STEPS.length} />
      <p className="g-big-emoji">{s.emoji}</p>
      <h2>{s.title}</h2>
      <p className="g-message">{s.body}</p>
      <Timer key={step} seconds={s.seconds} />
      <div className="g-actions">
        <button type="button" className="primary" onClick={() => (last ? onFinish() : setStep(step + 1))}>
          {last ? 'Finish' : 'Next'}
        </button>
      </div>
      <p className="muted small">Next comes slow breathing. You can skip any step.</p>
    </div>
  )
}

const GAMES = [
  'Name 5 animals that start with B',
  'Count backwards from 100 in 7s',
  'Find 5 purple things around you',
  'Name 10 fruits as fast as you can',
  'Spell your full name backwards',
  'Name a song for each letter of C-O-R-N',
  'Name 5 cities that start with M',
  'List everything that’s in your fridge',
  'Name every colour you can see right now',
  'Think of 5 films with a number in the title',
  'Name a food for every letter from A to J',
  'Describe the room around you like a detective',
  'Count all the round things you can see',
  'Name 6 things that are soft',
]

function Categories({ onFinish }: Props) {
  const [games] = useState(() => shuffle(GAMES))
  const [i, setI] = useState(0)
  return (
    <div className="g-task center-text">
      <p className="g-big-emoji">🧩</p>
      <h2>Give your mind something to chew on</h2>
      <p className="g-game" aria-live="polite">
        {games[i % games.length]}
      </p>
      <p className="muted small">Take your time. Getting it wrong is fine. The point is to focus.</p>
      <div className="g-actions">
        <button type="button" className="secondary" onClick={() => setI(i + 1)}>
          Another one
        </button>
        <button type="button" className="primary" onClick={onFinish}>
          Finish
        </button>
      </div>
    </div>
  )
}

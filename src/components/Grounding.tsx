import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import {
  SITUATIONS,
  SITUATION_INFO,
  STARTS_RIGHT_AWAY,
  TASKS_FOR,
  TASK_INFO,
  TASK_IDS,
  type Rating,
  type Situation,
  type TaskId,
} from '../../convex/groundingTasks'
import { GroundingTask } from './GroundingTasks'

type Flow = { situation: Situation; order: TaskId[]; i: number }
type Stage =
  | { s: 'pick' }
  | { s: 'all' }
  | ({ s: 'suggest' } & Flow)
  | ({ s: 'doing' } & Flow)
  | ({ s: 'rate' } & Flow)
  | ({ s: 'after'; rating: Rating } & Flow)

const isTask = (t: string): t is TaskId => (TASK_IDS as readonly string[]).includes(t)

const AFTER: Record<Rating, string> = {
  yes: 'I’m really glad. I’ll suggest this one first next time.',
  bit: 'A little is still something. Every bit of calm counts.',
  no: 'Thank you for trying. Not every tool fits every moment. I’ll suggest something else first next time.',
}

export function Grounding({ onBack, onBreathe }: { onBack: () => void; onBreathe: () => void }) {
  const ranked = useQuery(api.grounding.ranked)
  const latest = useQuery(api.moodLogs.mine, { limit: 1 })
  const rate = useMutation(api.grounding.rate)
  const [stage, setStage] = useState<Stage>({ s: 'pick' })

  const orderFor = (situation: Situation): TaskId[] => {
    const fromServer = ranked?.[situation].filter(isTask)
    return fromServer && fromServer.length > 0 ? fromServer : TASKS_FOR[situation]
  }

  const pick = (situation: Situation) => {
    const order = orderFor(situation)
    // At crisis level there's no choosing: the first task starts right away.
    setStage({ s: STARTS_RIGHT_AWAY[situation] ? 'doing' : 'suggest', situation, order, i: 0 })
  }

  if (stage.s === 'doing') {
    const task = stage.order[stage.i]
    return (
      <main className="screen checkin grounding">
        <div className="g-top">
          <button type="button" className="link-button back" onClick={() => setStage({ ...stage, s: 'suggest' })}>
            ← Back
          </button>
          <span className="muted small">
            {TASK_INFO[task].emoji} {TASK_INFO[task].title}
          </span>
        </div>
        <GroundingTask key={`${stage.situation}-${task}`} id={task} onFinish={() => setStage({ ...stage, s: 'rate' })} />
      </main>
    )
  }

  if (stage.s === 'rate' || stage.s === 'after') {
    const task = stage.order[stage.i]
    const next = () => setStage({ ...stage, s: 'suggest', i: (stage.i + 1) % stage.order.length })
    return (
      <main className="screen checkin grounding">
        {stage.s === 'rate' ? (
          <section className="card center-text g-rate">
            <h1>Did that help?</h1>
            <p className="muted">
              {TASK_INFO[task].emoji} {TASK_INFO[task].title}
            </p>
            <div className="g-rate-buttons">
              {(
                [
                  ['yes', '👍', 'Yes'],
                  ['bit', '🤏', 'A bit'],
                  ['no', '👎', 'Not really'],
                ] as const
              ).map(([rating, emoji, label]) => (
                <button
                  key={rating}
                  type="button"
                  className="g-rate-button"
                  onClick={() => {
                    setStage({ ...stage, s: 'after', rating })
                    void rate({ situation: stage.situation, taskId: task, rating }).catch(() => {})
                  }}
                >
                  <span aria-hidden="true">{emoji}</span>
                  {label}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section className="card center-text">
            <p className="g-big-emoji">💜</p>
            <p className="g-message">{AFTER[stage.rating]}</p>
          </section>
        )}
        {task === 'tipp' && (
          <button type="button" className="primary" onClick={onBreathe}>
            🌬️ Continue with slow breathing
          </button>
        )}
        {stage.s === 'after' && (
          <>
            <button type="button" className={task === 'tipp' ? 'secondary' : 'primary'} onClick={next}>
              Try something else
            </button>
            <button type="button" className="secondary" onClick={onBack}>
              I’m done for now
            </button>
          </>
        )}
      </main>
    )
  }

  if (stage.s === 'suggest') {
    const task = stage.order[stage.i]
    const info = TASK_INFO[task]
    const sit = SITUATION_INFO[stage.situation]
    return (
      <main className="screen checkin grounding">
        <button type="button" className="link-button back" onClick={() => setStage({ s: 'pick' })}>
          ← Back
        </button>
        <p className="muted small">
          {sit.emoji} {sit.title}
        </p>
        <section className="card g-suggest">
          <p className="g-suggest-label">{stage.i === 0 ? 'Let’s try' : 'How about'}</p>
          <p className="g-big-emoji">{info.emoji}</p>
          <h1>{info.title}</h1>
          <p className="muted">{info.blurb}</p>
        </section>
        <button type="button" className="primary" onClick={() => setStage({ ...stage, s: 'doing' })}>
          Start
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => setStage({ ...stage, i: (stage.i + 1) % stage.order.length })}
        >
          Try something else
        </button>
        <button type="button" className="link-button g-see-all" onClick={() => setStage({ s: 'all' })}>
          See all tasks
        </button>
      </main>
    )
  }

  if (stage.s === 'all') {
    return (
      <main className="screen checkin grounding">
        <button type="button" className="link-button back" onClick={() => setStage({ s: 'pick' })}>
          ← Back
        </button>
        <section>
          <h1>All grounding tasks</h1>
          <p className="muted">Practising on calmer days makes them easier to reach for on hard ones.</p>
        </section>
        {SITUATIONS.map((situation) => {
          const order = orderFor(situation)
          return (
            <section key={situation} className="g-group">
              <h2>
                {SITUATION_INFO[situation].emoji} {SITUATION_INFO[situation].title}
              </h2>
              {order.map((task, i) => (
                <button
                  key={task}
                  type="button"
                  className="g-task-row"
                  onClick={() => setStage({ s: 'doing', situation, order, i })}
                >
                  <span className="g-task-emoji" aria-hidden="true">
                    {TASK_INFO[task].emoji}
                  </span>
                  <span>
                    <strong>{TASK_INFO[task].title}</strong>
                    <span className="muted small">{TASK_INFO[task].blurb}</span>
                  </span>
                </button>
              ))}
            </section>
          )
        })}
      </main>
    )
  }

  // Very low last check-in: put "too much" first.
  const lowest = (latest?.[0]?.score ?? 100) < 20
  const situations: Situation[] = lowest ? ['overwhelmed', 'split', 'numb'] : [...SITUATIONS]
  return (
    <main className="screen checkin grounding">
      <button type="button" className="link-button back" onClick={onBack}>
        ← Back
      </button>
      <section>
        <h1>What’s happening?</h1>
        <p className="muted">Pick the closest one. I’ll suggest one thing to try.</p>
      </section>
      <div className="g-situations">
        {situations.map((situation) => {
          const info = SITUATION_INFO[situation]
          return (
            <button key={situation} type="button" className={`g-situation s-${situation}`} onClick={() => pick(situation)}>
              <span className="g-situation-emoji" aria-hidden="true">
                {info.emoji}
              </span>
              <span>
                <strong>{info.title}</strong>
                <span className="g-situation-sub">{info.sub}</span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="muted small center-text">If you might hurt yourself, hold the purple corn in the corner to alert your buddy.</p>
      <button type="button" className="link-button g-see-all" onClick={() => setStage({ s: 'all' })}>
        See all tasks
      </button>
    </main>
  )
}

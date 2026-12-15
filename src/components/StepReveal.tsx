import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { finishesMap, mapOf } from '../lib/cornMaps'
import { CharacterFigure } from './Characters'
import { Kernel } from './Kernel'

type Step = NonNullable<FunctionReturnType<typeof api.board.unseenStep>>

/** How long the hop takes before the buttons (or the bag of kernels) show. Matches .step-hop in index.css. */
const HOP_MS = 1500

/** Full screen when the character moves forward: it hops to the new square, and opens the bag on a bonus square. */
export function StepReveal() {
  const step = useQuery(api.board.unseenStep)
  // Hide a step right away on tap, without waiting for the server.
  const [done, setDone] = useState<Id<'boardSteps'>[]>([])
  if (!step || done.includes(step._id)) return null
  return <OneStep key={step._id} step={step} onDone={() => setDone((d) => [...d, step._id])} />
}

function OneStep({ step, onDone }: { step: Step; onDone: () => void }) {
  const markSeen = useMutation(api.board.markSeen)
  const [hopped, setHopped] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setHopped(true), HOP_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const finish = () => {
    onDone()
    void markSeen({ stepId: step._id }).catch(() => {})
  }

  const bonus = step.bonus > 0
  const showBag = hopped && bonus

  return (
    <div className="gift-overlay step-overlay" role="dialog" aria-label={`You moved to day ${mapOf(step.square).day}`}>
      <p className="gift-overlay-title">
        {finishesMap(step.square)
          ? `You finished ${mapOf(step.square).name.toLowerCase()}! 🎉`
          : step.hardDay
            ? 'You did it, even on a hard day 💜'
            : 'You moved forward! 🌽'}
      </p>

      {showBag ? (
        <div className="step-gift">
          <div className="step-kernels" aria-hidden="true">
            {Array.from({ length: step.bonus }, (_, i) => (
              <span key={i} style={{ animationDelay: `${i * 0.12}s` }}>
                <Kernel size={34} />
              </span>
            ))}
          </div>
          <p>
            You found a bag of <strong>{step.bonus} kernels</strong>!
          </p>
        </div>
      ) : (
        <svg className="step-strip" viewBox="0 0 300 150" aria-hidden="true">
          <path className="board-road-edge" d="M20 120 L280 120" />
          <path className="board-road" d="M20 120 L280 120" />
          {[step.square - 1, step.square].map((s, i) => (
            <g
              key={s}
              className={`board-square ${i === 0 ? 'passed' : bonus ? 'gift' : 'ahead'}`}
              transform={`translate(${70 + i * 160} 120)`}
            >
              <circle r="21" />
              <text className={(i === 1 && bonus) || finishesMap(s) ? 'board-emoji' : 'board-number'} dy="0.35em">
                {s === 0 ? 'Start' : i === 1 && bonus ? '🎁' : finishesMap(s) ? '🏁' : mapOf(s).day}
              </text>
            </g>
          ))}
          <g transform="translate(70 74)">
            <g className="step-hop">
              <g transform="scale(0.45)">
                <CharacterFigure character={step.character} accessory={step.accessory} />
              </g>
            </g>
          </g>
        </svg>
      )}

      <p className="step-square">
        {finishesMap(step.square) ? (
          `Tomorrow: ${mapOf(step.square + 1).name.toLowerCase()}`
        ) : (
          <span className="step-earned">
            +1 <Kernel size={16} /> for today's goals
          </span>
        )}
      </p>

      <div className="gift-overlay-actions">
        {hopped && (
          <button type="button" className="secondary" onClick={finish}>
            Lovely 💜
          </button>
        )}
      </div>
    </div>
  )
}

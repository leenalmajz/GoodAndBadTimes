import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { finishesMap, mapOf } from '../lib/cornMaps'
import { CharacterFigure } from './Characters'

type Step = NonNullable<FunctionReturnType<typeof api.board.unseenStep>>

/** How long the hop takes before the buttons (or the gift) show. Matches .step-hop in index.css. */
const HOP_MS = 1500

/** Full screen when the character moves forward: it hops to the new square, and opens a gift on a gift square. */
export function StepReveal() {
  const step = useQuery(api.board.unseenStep)
  // Hide a step right away on tap, without waiting for the server.
  const [done, setDone] = useState<Id<'boardSteps'>[]>([])
  if (!step || done.includes(step._id)) return null
  return <OneStep key={step._id} step={step} onDone={() => setDone((d) => [...d, step._id])} />
}

function OneStep({ step, onDone }: { step: Step; onDone: () => void }) {
  const markSeen = useMutation(api.board.markSeen)
  const wear = useMutation(api.board.wear)
  const [hopped, setHopped] = useState(false)
  const [wearing, setWearing] = useState(step.accessory)

  useEffect(() => {
    const timer = window.setTimeout(() => setHopped(true), HOP_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const finish = () => {
    onDone()
    void markSeen({ stepId: step._id }).catch(() => {})
  }
  const wearIt = () => {
    if (!step.gift) return
    setWearing(step.gift.id)
    void wear({ accessory: step.gift.id }).catch(() => {})
    window.setTimeout(finish, 1200)
  }

  const { gift } = step
  const showGift = hopped && gift !== null
  const justWore = wearing !== step.accessory

  return (
    <div className="gift-overlay step-overlay" role="dialog" aria-label={`You moved to square ${step.square}`}>
      <p className="gift-overlay-title">
        {finishesMap(step.square)
          ? `You finished ${mapOf(step.square).name.toLowerCase()}! 🎉`
          : step.hardDay
            ? 'You did it, even on a hard day 💜'
            : 'You moved forward! 🌽'}
      </p>

      {showGift ? (
        <div className="step-gift">
          <svg className="step-gift-portrait" viewBox="-52 -42 104 104" aria-hidden="true">
            <CharacterFigure character={step.character} accessory={wearing} />
          </svg>
          <p>
            <span className="step-gift-emoji" aria-hidden="true">
              {gift.emoji}
            </span>
            You unlocked: <strong>{gift.name}</strong>
          </p>
        </div>
      ) : (
        <svg className="step-strip" viewBox="0 0 300 150" aria-hidden="true">
          <path className="board-road-edge" d="M20 120 L280 120" />
          <path className="board-road" d="M20 120 L280 120" />
          {[step.square - 1, step.square].map((s, i) => (
            <g key={s} className={`board-square ${i === 0 ? 'passed' : gift ? 'gift' : 'ahead'}`} transform={`translate(${70 + i * 160} 120)`}>
              <circle r="21" />
              <text className={(i === 1 && gift) || finishesMap(s) ? 'board-emoji' : 'board-number'} dy="0.35em">
                {s === 0 ? 'Start' : i === 1 && gift ? '🎁' : finishesMap(s) ? '🏁' : mapOf(s).day}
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
        {finishesMap(step.square) ? `Tomorrow: ${mapOf(step.square + 1).name.toLowerCase()}` : `Day ${mapOf(step.square).day}`}
      </p>

      <div className="gift-overlay-actions">
        {/* After "Wear it" the overlay closes on its own. */}
        {hopped && !justWore && (
          <>
            {showGift && wearing !== gift.id && (
              <button type="button" className="primary" onClick={wearIt}>
                Wear it
              </button>
            )}
            <button type="button" className="secondary" onClick={finish}>
              Lovely 💜
            </button>
          </>
        )}
      </div>
    </div>
  )
}

import type { RefObject } from 'react'
import { STICKER_IDS, STICKER_NAMES, isStickerId, type StickerId } from '../../convex/stickers'
import type { StickerPlacer } from '../lib/useStickerPlacer'
import { Sticker } from './Sticker'

type Shown = { id: string; x: number; y: number; r: number }

const style = (s: Shown) => ({
  left: `${s.x}%`,
  top: `${s.y}%`,
  transform: `translate(-50%, -50%) rotate(${s.r}deg)`,
})

/** Stickers stuck on a surface. Pass `placer` to make them draggable. */
export function StickerLayer({
  stickers,
  size,
  placer,
  layerRef,
}: {
  stickers: (Shown & { key?: number })[]
  size: number
  placer?: StickerPlacer
  layerRef?: RefObject<HTMLDivElement | null>
}) {
  return (
    <div className="sticker-layer" ref={layerRef} aria-hidden={placer ? undefined : true}>
      {stickers.map((st, i) => {
        if (!isStickerId(st.id)) return null
        const key = st.key ?? i
        return placer ? (
          <span
            key={key}
            className={`placed-sticker editable${placer.drag?.from === key ? ' lifted' : ''}`}
            style={style(st)}
            role="img"
            aria-label={`${STICKER_NAMES[st.id]} sticker. Drag to move, drag off to remove.`}
            {...placer.handlers(st.id, key)}
          >
            <Sticker id={st.id} size={size} />
          </span>
        ) : (
          <span key={key} className="placed-sticker" style={style(st)}>
            <Sticker id={st.id} size={size} />
          </span>
        )
      })}
    </div>
  )
}

/** The star tab that opens the tray. */
export function StickerTab({ placer, className = '' }: { placer: StickerPlacer; className?: string }) {
  return (
    <button
      type="button"
      className={`sticker-tab ${className}${placer.trayOpen ? ' open' : ''}`}
      aria-expanded={placer.trayOpen}
      aria-label={placer.trayOpen ? 'Close stickers' : 'Stickers'}
      onClick={() => placer.setTrayOpen((o) => !o)}
    >
      <Sticker id="star" size={30} />
    </button>
  )
}

/** Small, see-through stickers to drag from. */
export function StickerTray({ placer, size = 34, className = '' }: { placer: StickerPlacer; size?: number; className?: string }) {
  if (!placer.trayOpen) return null
  return (
    <div className={`sticker-tray ${className}`} ref={placer.trayRef} aria-label="Stickers: drag one onto the page">
      {STICKER_IDS.map((id: StickerId) => (
        <span key={id} className={`tray-sticker${placer.full ? ' full' : ''}`} role="img" aria-label={STICKER_NAMES[id]} {...placer.handlers(id, 'tray')}>
          <Sticker id={id} size={size} />
        </span>
      ))}
    </div>
  )
}

/** The sticker following your finger while dragging. Render outside any 3D-transformed parent. */
export function StickerGhost({ placer, size }: { placer: StickerPlacer; size: number }) {
  const d = placer.drag
  if (!d) return null
  return (
    <span className="sticker-ghost" style={{ left: d.x, top: d.y }} aria-hidden="true">
      <Sticker id={d.id} size={size} />
    </span>
  )
}

import { useRef, useState } from 'react'
import type { StickerId } from '../../convex/stickers'

export type Placed<Side extends string = string> = { key: number; id: StickerId; x: number; y: number; r: number; side?: Side }
export type StickerDrag = { id: StickerId; from: number | 'tray'; startX: number; startY: number; x: number; y: number }

const inside = (r: DOMRect | undefined, x: number, y: number) =>
  !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom

/**
 * Drag stickers from a tray onto a surface, move them, or drag them off to peel them away.
 * Attach `surfaceRef` to the surface new stickers land on (the visible side) and `trayRef` to the tray.
 */
export function useStickerPlacer<Side extends string = string>(max: number, side?: Side) {
  const [placed, setPlaced] = useState<Placed<Side>[]>([])
  const [drag, setDrag] = useState<StickerDrag | null>(null)
  const [trayOpen, setTrayOpen] = useState(false)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const trayRef = useRef<HTMLDivElement>(null)
  const nextKey = useRef(0)
  const full = placed.length >= max

  const start = (e: React.PointerEvent, id: StickerId, from: number | 'tray') => {
    if (from === 'tray' && full) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, from, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY })
  }
  const move = (e: React.PointerEvent) => {
    if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY })
  }
  const end = () => {
    if (!drag) return
    setDrag(null)
    const surface = surfaceRef.current?.getBoundingClientRect()
    if (!surface) return
    const tray = trayRef.current?.getBoundingClientRect()
    const tapped = Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 8
    const onSurface = inside(surface, drag.x, drag.y) && !inside(tray, drag.x, drag.y)
    const at = (x: number, y: number) => ({
      x: Math.min(95, Math.max(5, ((x - surface.left) / surface.width) * 100)),
      y: Math.min(95, Math.max(5, ((y - surface.top) / surface.height) * 100)),
    })
    if (drag.from === 'tray') {
      // A tap drops the sticker near the middle; a drag drops it where you let go.
      if (!tapped && !onSurface) return
      const pos = tapped ? { x: 35 + Math.random() * 20, y: 40 + Math.random() * 20 } : at(drag.x, drag.y)
      const key = nextKey.current++
      setPlaced((list) => [...list, { key, id: drag.id, ...pos, r: Math.round(Math.random() * 24 - 12), side }])
      navigator.vibrate?.(15)
      return
    }
    if (tapped) return
    const from = drag.from
    if (!onSurface) setPlaced((list) => list.filter((s) => s.key !== from))
    else setPlaced((list) => list.map((s) => (s.key === from ? { ...s, ...at(drag.x, drag.y) } : s)))
  }

  const handlers = (id: StickerId, from: number | 'tray') => ({
    onPointerDown: (e: React.PointerEvent) => start(e, id, from),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: () => setDrag(null),
  })

  /** What to send to the server. */
  const placements = () =>
    placed.map(({ id, x, y, r, side: s }) => ({ id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, r, side: s }))

  const clear = () => setPlaced([])

  return { placed, clear, drag, full, trayOpen, setTrayOpen, surfaceRef, trayRef, handlers, placements }
}

export type StickerPlacer = ReturnType<typeof useStickerPlacer>

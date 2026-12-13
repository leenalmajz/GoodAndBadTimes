import { useEffect, useRef, useState, type RefObject } from 'react'
import { H, PAPER, W, drawStroke, paint, type Stroke } from '../lib/drawing'

type Props = {
  /** Shared stroke list, so several canvases show the same drawing. */
  store: RefObject<Stroke[]>
  color: string
  size: number
  /** Bump to redraw after strokes change elsewhere (undo, clear, the other canvas). */
  version: number
  /** Called with the new stroke count whenever strokes are added or removed. */
  onChange: (count: number) => void
  /** Full-screen mode: two fingers pinch to zoom and pan, one finger draws. */
  zoomable?: boolean
}

type View = { scale: number; x: number; y: number }
const MAX_ZOOM = 5

export function DrawingCanvas({ store, color, size, version, onChange, zoomable = false }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const current = useRef<Stroke | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; mid: { x: number; y: number }; view: View } | null>(null)
  const locked = useRef(false) // after a pinch, ignore the remaining finger until all are lifted
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 })
  const resolution = zoomable ? 2 : 1

  const ctx = () => canvasRef.current?.getContext('2d') ?? null

  useEffect(() => {
    const c = ctx()
    if (c) paint(c, store.current, resolution)
  }, [store, version, resolution])

  // Stop iOS Safari from zooming the whole page during a pinch.
  useEffect(() => {
    const frame = frameRef.current
    if (!zoomable || !frame) return
    const prevent = (e: Event) => e.preventDefault()
    frame.addEventListener('gesturestart', prevent)
    frame.addEventListener('touchmove', prevent, { passive: false })
    return () => {
      frame.removeEventListener('gesturestart', prevent)
      frame.removeEventListener('touchmove', prevent)
    }
  }, [zoomable])

  const toCanvas = (clientX: number, clientY: number): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return [((clientX - rect.left) / rect.width) * W, ((clientY - rect.top) / rect.height) * H]
  }

  const local = (clientX: number, clientY: number) => {
    const rect = frameRef.current!.getBoundingClientRect()
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()]
    pinch.current = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      view,
    }
  }

  const clampView = (v: View): View => {
    const frame = frameRef.current
    if (!frame) return v
    const w = frame.clientWidth
    const h = frame.clientHeight
    return {
      scale: v.scale,
      x: Math.min(0, Math.max(w - w * v.scale, v.x)),
      y: Math.min(0, Math.max(h - h * v.scale, v.y)),
    }
  }

  return (
    <div
      ref={frameRef}
      className={`drawing-frame${zoomable ? ' zoomable' : ''}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, local(e.clientX, e.clientY))
        if (zoomable && pointers.current.size === 2) {
          // A second finger means zoom, not draw: drop the line the first finger just started.
          if (current.current) {
            const strokes = store.current
            const i = strokes.indexOf(current.current)
            if (i >= 0) strokes.splice(i, 1)
            current.current = null
            const c = ctx()
            if (c) paint(c, strokes, resolution)
            onChange(strokes.length)
          }
          locked.current = true
          startPinch()
          return
        }
        if (pointers.current.size > 1 || locked.current) return
        const stroke: Stroke = { color: color === 'eraser' ? PAPER : color, size, points: [toCanvas(e.clientX, e.clientY)] }
        current.current = stroke
        store.current.push(stroke)
        const c = ctx()
        if (c) drawStroke(c, stroke)
        onChange(store.current.length)
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId)) return
        pointers.current.set(e.pointerId, local(e.clientX, e.clientY))
        if (pinch.current && pointers.current.size >= 2) {
          const [a, b] = [...pointers.current.values()]
          const p = pinch.current
          const scale = Math.min(MAX_ZOOM, Math.max(1, (p.view.scale * Math.hypot(a.x - b.x, a.y - b.y)) / p.dist))
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
          // Keep the point that was under the fingers under them while zooming and moving.
          const k = scale / p.view.scale
          setView(clampView({ scale, x: mid.x - (p.mid.x - p.view.x) * k, y: mid.y - (p.mid.y - p.view.y) * k }))
          return
        }
        const s = current.current
        if (!s) return
        s.points.push(toCanvas(e.clientX, e.clientY))
        const c = ctx()
        if (c) drawStroke(c, s, s.points.length - 1)
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId)
        if (pointers.current.size < 2) pinch.current = null
        if (pointers.current.size === 0) {
          locked.current = false
          current.current = null
        }
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId)
        pinch.current = null
        if (pointers.current.size === 0) {
          locked.current = false
          current.current = null
        }
      }}
    >
      <div
        className="drawing-zoom"
        style={zoomable ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : undefined}
      >
        <canvas ref={canvasRef} width={W * resolution} height={H * resolution} className="drawing-canvas" />
      </div>
      {zoomable && view.scale > 1.01 && (
        <button
          type="button"
          className="zoom-reset"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setView({ scale: 1, x: 0, y: 0 })}
        >
          {Math.round(view.scale * 10) / 10}× · Reset
        </button>
      )}
    </div>
  )
}

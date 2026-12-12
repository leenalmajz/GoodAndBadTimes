import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'

export const PAPER = '#fffaf0'
const W = 900
const H = 600

type Stroke = { color: string; size: number; points: [number, number][] }

export type DrawingHandle = {
  isEmpty: () => boolean
  undo: () => void
  clear: () => void
  toBlob: () => Promise<Blob | null>
}

/** A 3:2 drawing surface. Color 'eraser' paints with the paper color. */
export function DrawingCanvas({
  color,
  size,
  onChange,
  ref,
}: {
  color: string
  size: number
  onChange: (empty: boolean) => void
  ref: Ref<DrawingHandle>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Stroke[]>([])
  const current = useRef<Stroke | null>(null)

  const ctx = () => canvasRef.current?.getContext('2d') ?? null

  const paintBackground = () => {
    const c = ctx()
    if (!c) return
    c.fillStyle = PAPER
    c.fillRect(0, 0, W, H)
  }

  const drawStroke = (s: Stroke, from = 0) => {
    const c = ctx()
    if (!c || s.points.length === 0) return
    c.strokeStyle = s.color
    c.fillStyle = s.color
    c.lineWidth = s.size
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (s.points.length === 1) {
      const [x, y] = s.points[0]
      c.beginPath()
      c.arc(x, y, s.size / 2, 0, Math.PI * 2)
      c.fill()
      return
    }
    c.beginPath()
    const start = Math.max(0, from - 1)
    c.moveTo(...s.points[start])
    for (let i = start + 1; i < s.points.length; i++) c.lineTo(...s.points[i])
    c.stroke()
  }

  const redraw = () => {
    paintBackground()
    strokes.current.forEach((s) => drawStroke(s))
  }

  useEffect(paintBackground, [])

  useImperativeHandle(ref, () => ({
    isEmpty: () => strokes.current.length === 0,
    undo: () => {
      strokes.current.pop()
      redraw()
      onChange(strokes.current.length === 0)
    },
    clear: () => {
      strokes.current = []
      redraw()
      onChange(true)
    },
    toBlob: () => new Promise((resolve) => canvasRef.current?.toBlob(resolve, 'image/png') ?? resolve(null)),
  }))

  const point = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - rect.left) / rect.width) * W, ((e.clientY - rect.top) / rect.height) * H]
  }

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="drawing-canvas"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const stroke: Stroke = { color: color === 'eraser' ? PAPER : color, size, points: [point(e)] }
        current.current = stroke
        strokes.current.push(stroke)
        drawStroke(stroke)
        onChange(false)
      }}
      onPointerMove={(e) => {
        const s = current.current
        if (!s) return
        s.points.push(point(e))
        drawStroke(s, s.points.length - 1)
      }}
      onPointerUp={() => (current.current = null)}
      onPointerCancel={() => (current.current = null)}
    />
  )
}

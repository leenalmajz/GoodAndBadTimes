// Shared drawing helpers for the postcard canvas.

export const PAPER = '#fffaf0'
/** Logical drawing size; strokes are stored in these units. */
export const W = 900
export const H = 600

export type Stroke = { color: string; size: number; points: [number, number][] }

export function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], scale: number) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  strokes.forEach((s) => drawStroke(ctx, s))
}

export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, from = 0) {
  if (s.points.length === 0) return
  ctx.strokeStyle = s.color
  ctx.fillStyle = s.color
  ctx.lineWidth = s.size
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (s.points.length === 1) {
    const [x, y] = s.points[0]
    ctx.beginPath()
    ctx.arc(x, y, s.size / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  const start = Math.max(0, from - 1)
  ctx.beginPath()
  ctx.moveTo(...s.points[start])
  for (let i = start + 1; i < s.points.length; i++) ctx.lineTo(...s.points[i])
  ctx.stroke()
}

/** Render the strokes to a PNG (900×600), independent of any on-screen canvas. */
export function strokesToBlob(strokes: Stroke[]): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  paint(ctx, strokes, 1)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}


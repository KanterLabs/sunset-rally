// The scenery is painted at the viewport resolution when the court changes.
export function randomSource(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

export function gradient(g, top, bottom, stops) {
  const paint = g.createLinearGradient(0, top, 0, bottom)
  stops.forEach(([at, color]) => paint.addColorStop(at, color))
  return paint
}

export function glow(g, x, y, r, color, scale = 1) {
  g.save()
  g.translate(x, y)
  g.scale(1, scale)
  const paint = g.createRadialGradient(0, 0, 0, 0, 0, r)
  paint.addColorStop(0, color)
  paint.addColorStop(1, color.slice(0, 7) + '00')
  g.fillStyle = paint
  g.fillRect(-r, -r, r * 2, r * 2)
  g.restore()
}

export function oval(g, x, y, rx, ry, color) {
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
}

export function poly(g, points, color) {
  g.beginPath()
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
  g.closePath()
  g.fillStyle = color
  g.fill()
}

export function line(g, x0, y0, x1, y1, color, width) {
  g.strokeStyle = color
  g.lineWidth = width
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(x1, y1)
  g.stroke()
}

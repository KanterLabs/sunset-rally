import { gradient, poly, line, randomSource, oval } from './paint.js'

// A frond follows a curving spine. Overlapping split leaves catch the rim light.
function frond(g, length, lift, drop, breadth, base, rim, rand) {
  const y = t => -4 * lift * t * (1 - t) + drop * t * t
  const w = t => breadth * Math.pow(Math.sin(Math.PI * t), .74) * (1.23 - t * .68)
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(length * .5, -lift * 2 - breadth * .46, length, drop)
  g.quadraticCurveTo(length * .52, -lift * 2 + breadth * 1.15, 0, 0)
  g.fillStyle = base
  g.fill()
  for (let i = 0; i < 37; i++) {
    const t = (i + .5) / 38
    const x = length * t
    const height = w(t)
    const dx = (length * .08 + height * .26) * (1.25 - t * .6)
    const tipX = x + dx * (1 + rand() * .55)
    const tipY = y(tipX / length) + height * (.73 + rand() * .52) + 2
    const mid = (x + tipX) / 2
    g.beginPath()
    g.moveTo(x - 5, y(t) - 3)
    g.quadraticCurveTo(mid, y(t) + (tipY - y(t)) * .19, tipX, tipY)
    g.quadraticCurveTo(mid - 2, y(t) + (tipY - y(t)) * .53, x - 9, y(t) + 2)
    g.fillStyle = base
    g.fill()
    if (i % 4 === 0) {
      g.strokeStyle = rim
      g.lineWidth = 1.3
      g.stroke()
    }
    const tip = t + .072
    poly(g, [x - 6, y(t) + 3, length * tip, y(tip) - .37 * height * (.4 + rand()),
      x + 6, y(t) + 5], base)
  }
  g.strokeStyle = rim
  g.lineWidth = 2.2
  g.beginPath()
  g.moveTo(0, 1)
  g.quadraticCurveTo(length * .5, -lift * 2 - breadth * .37, length, drop)
  g.stroke()
}

export function palm(g, x, y, scale, lean, seed, colors) {
  const rand = randomSource(seed)
  const [bark, leaf, lit, edge] = colors
  g.save()
  g.translate(x, y)
  g.scale(scale, Math.abs(scale))
  const center = t => lean * (1 - Math.pow(1 - t, 1.8))
  const radius = t => 9 + 7 * t + Math.sin(t * 41) * 1.2
  const points = []
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    points.push(center(t) - radius(t), 510 * t)
  }
  for (let i = 60; i >= 0; i--) {
    const t = i / 60
    points.push(center(t) + radius(t), 510 * t)
  }
  poly(g, points, bark)
  for (let i = 2; i < 45; i++) {
    const t = i / 45, r = radius(t), u = center(t), v = 510 * t
    poly(g, [u - r, v, u + r, v + 5, u + r + 1, v + 8, u - r, v + 1], leaf)
    line(g, u - r + 1, v, center(t - .018) - r + 1, v - 7, edge, 1.8)
  }
  for (const [length, lift, drop, width] of [
    [180, 98, -80, 44], [-83, 76, -120, 42], [-216, 66, -46, 54],
    [240, 48, 66, 42], [-206, 9, 113, 45], [72, 12, 165, 40],
    [-305, 57, 40, 56], [292, 101, -26, 53], [-125, 0, 174, 50],
    [187, 10, 144, 60], [345, 53, 84, 59], [256, -8, 137, 54],
  ]) {
    g.save()
    if (length < 0) g.scale(-1, 1)
    frond(g, Math.abs(length) * (.94 + .12 * rand()), lift, drop, width,
      rand() < .5 ? leaf : lit, edge, rand)
    g.restore()
  }
  oval(g, 2, 5, 14, 13, bark)
  g.restore()
}

export function foliage(g, x, y, scale, colors) {
  const rand = randomSource(91)
  g.save()
  g.translate(x, y)
  g.scale(scale, Math.abs(scale))
  for (let i = 0; i < 18; i++) {
    g.save()
    g.translate(rand() * 126 - 40, 36 + rand() * 35)
    g.rotate(rand() * 2 - .31)
    const h = 65 + rand() * 162, w = h * (.13 + .1 * rand())
    const fill = gradient(g, -h, 0, [[0, colors[2]], [.42, colors[1]], [1, colors[0]]])
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(-w, -h * .39, -.9 * w, -h * .78, 0, -h)
    g.bezierCurveTo(w * 1.4, -.63 * h, w * .33, -.3 * h, 0, 0)
    g.fillStyle = fill
    g.fill()
    poly(g, [0, -h, -3, -h * .43, 0, -h * .14], colors[3])
    g.restore()
  }
  g.restore()
}

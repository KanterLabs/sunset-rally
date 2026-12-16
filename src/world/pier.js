import { gradient, poly, randomSource, oval, line, glow } from './paint.js'

function rail(g, w, y, rand) {
  const spacing = 193
  for (let x = 24; x < w + spacing; x += spacing) {
    for (const [offset, color, width] of [[0, '#673650', 5], [-2, '#ef9160', 1.6]]) {
      g.beginPath()
      g.moveTo(x - spacing, y - 80 + offset)
      g.quadraticCurveTo(x - spacing / 2, y - 22 + offset, x, y - 80 + offset)
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    }
    const h = y - 100 - rand() * 6
    const left = x < w * .7
    const d = left ? -1 : 1
    const length = 144 * ((x - w * .7) / w)
    poly(g, [x - 12, y, x + 11, y, x + length + 16, y + 46, x + length - 16, y + 46], '#491f4b85')
    g.fillStyle = '#813b47'
    g.fillRect(x - 10, h, 20, y - h)
    g.fillStyle = '#502849'
    g.fillRect(x, h, 10 * d, y - h)
    g.fillStyle = '#ffad5d'
    g.fillRect(x - 10 * d, h, 2 * d, y - h)
    g.fillStyle = '#432344'
    g.fillRect(x - 11, h + 5, 22, 6)
    oval(g, x, h + 1, 11, 3, '#fbb071')
    for (let j = 0; j < 4; j++) {
      g.fillStyle = ['#451f3e','#a2594a','#de8652','#653049'][j]
      g.fillRect(x - 12, h + 18 + j * 3, 24, 3)
    }
  }
}

export function pier(g, w, top, bottom, sun) {
  const rand = randomSource(310)
  const r = (bottom - top) / 465
  g.fillStyle = gradient(g, top, bottom, [[0, '#d86c49'], [.35, '#ba5944'], [1, '#68324c']])
  g.fillRect(0, top, w, bottom - top)
  g.save()
  g.beginPath()
  g.rect(0,top,w,bottom-top)
  g.clip()
  glow(g, sun, top + 4, w * .45, '#ffbe5def', 1)
  g.restore()
  // Receding boards with offset joints and fine, tapered wood grain.
  let y = top
  for (let i = 0; y < bottom; i++) {
    const h = (11 + i * 1.98) * r
    g.fillStyle = rand() < .45 ? '#ffce7414' : '#4b174230'
    g.fillRect(0, y, w, h)
    line(g, 0, y, w, y, '#42183cb3', h * .069)
    line(g, 0, y + 2, w, y + 2, '#ffbf745a', h * .036)
    for (let j = 0; j < w / 25; j++) {
      const x = rand() * (w + 220) - 220
      const v = y + (rand() * .76 + .12) * h
      const size = rand() * h * 9
      poly(g, [x, v, x + size * .42, v + h * rand() * .056, x + size, v - 1],
        rand() < .5 ? '#51204752' : '#ffbe7640')
    }
    const len = h * 17
    for (let x = -rand() * len; x < w; x += len) {
      const dx = (x - w / 2) * h / (y - top + 320)
      line(g, x, y, x + dx, y + h, '#542044aa', h * .045)
      for (const at of [.26, .74]) {
        for (const dir of [-1, 1]) oval(g, x + dx * at + dir * h * .23, y + h * at, h * .037, h * .026, '#56233e')
      }
    }
    y += h
  }
  rail(g, w, top + 14, rand)
  glow(g, w * .27, bottom - 60, w * .58, '#281337a1', .64)
}

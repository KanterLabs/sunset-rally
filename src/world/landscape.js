import { gradient, glow, poly, line, oval, randomSource } from './paint.js'
import { palm, foliage } from './palms.js'
import { pier } from './pier.js'

function cloud(g, x, y, w, h, rand, paint, rim) {
  g.save()
  g.translate(x, y)
  g.scale(w / 400, h / 100)
  g.beginPath()
  g.moveTo(-12, 0)
  for (let i = 0; i <= 13; i++) {
    const a = i / 13, b = (i + 1) / 13
    const u = Math.pow(Math.sin(Math.PI * a), 2)
    const v = Math.pow(Math.max(0, Math.sin(Math.PI * b)), 2)
    const high = u * (rand() * 29 + 62) + rand() * 11
    g.quadraticCurveTo(i * 30 + 10, -high, i * 30 + 30, -v * (rand() * 34 + 29))
  }
  g.lineTo(283, 7)
  g.lineTo(80, 5)
  g.fillStyle = paint
  g.fill()
  poly(g, [-58, 1, 290, 0, 409, 4, 183, 7], rim)
  poly(g, [110, 14, 360, 12, 390, 15, 143, 18], rim)
  g.restore()
}

function sky(g, w, sun, horizon, rand, compact) {
  g.fillStyle = gradient(g, 0, horizon, [
    [0, '#7445ad'], [.23, '#bc57ad'], [.46, '#f57093'], [.74, '#ff9662'], [1, '#ffcb63'],
  ])
  g.fillRect(0, 0, w, horizon + 1)
  const y = horizon - (compact ? 88 : 123)
  const size = compact ? 55 : 88
  glow(g, sun, y, w * .54, '#ff9d4875', .64)
  const clouds = [[-.2, .45, .54, 116], [.13, .61, .35, 73], [.32, .32, .23, 32], [.96,.59,.5,148],
    [.75, .46, .23, 59], [.89, .39, .19, 57], [.39,.72,.16,42], [.57,.56,.11,13], [.02,.28,.38,61]]
  for (const [x, v, width, h] of clouds) {
    cloud(g, x * w, v * horizon, w * width, h, rand, '#ffab9955', '#ffd59670')
  }
  for (let i = 0; i < 44; i++) {
    const x = rand() * w, v = (.32 + .64 * rand()) * horizon
    poly(g, [x, v, x + rand() * w * .1, v - rand() * 4, x + rand() * w * .15, v], '#ffdfa842')
  }
  glow(g, sun, y, size * 4.4, '#ffad38de')
  glow(g, sun, y, size * 2.1, '#ffea5db0')
  glow(g, sun, y, size * 1.23, '#fff6a1ff')
  oval(g, sun, y, size, size, gradient(g, y - size, y + size, [[0, '#ffffe6'], [.52, '#fffbc1'], [1,'#ffde69']]))
  for (const [a,b,c] of [[-2.2,.33,1.8], [-.42,.65,1.9], [-1.28,.81,1.5], [.68,.46,1.9]]) {
    const x = sun + a * size, v = y + b * size
    poly(g, [x, v, x + size * c * .45, v - 2, x + size * c, v + 1, x + size * c * .33, v + 2], '#ffbb658f')
  }
  for (const [u,v,size] of [[.53,.42,12],[.556,.368,7],[.567,.458,6],[.83,.64,8],[.846,.61,5]]) {
    const x = u * w, y = v * horizon
    g.fillStyle = '#542452'
    g.beginPath()
    g.moveTo(x - size, y - size * .4)
    g.quadraticCurveTo(x - 3, y - 5, x, y)
    g.quadraticCurveTo(x + size * .47, y - size * .7, x + size, y - size * .56)
    g.quadraticCurveTo(x + 3, y - 3, x, y + 3)
    g.quadraticCurveTo(x - 4, y - 2, x - size, y - size * .4)
    g.fill()
  }
}

function ridge(g, w, horizon, nodes, fill, rand, rough) {
  const pts = [0, horizon + 2]
  let index = 1
  let noise = 0
  for (let x = 0; x <= w; x += 2) {
    if (x > nodes[index][0] * w) index++
    const [u,a] = nodes[index - 1], [v,b] = nodes[index]
    const h = a + (b - a) * (x / w - u) / (v - u)
    noise = .86 * noise + (rand() - .5) * rough
    pts.push(x, horizon - Math.max(0, h + noise))
  }
  pts.push(w, horizon, w, horizon + 2)
  poly(g, pts, fill)
}

function sea(g, w, horizon, deck, sun, rand) {
  const depth = deck - horizon
  g.fillStyle = gradient(g, horizon, deck, [
    [0, '#af639b'], [.08, '#bd75a6'], [.39, '#7371ad'], [.76, '#455da1'], [1, '#274c85']])
  g.fillRect(0, horizon, w, depth)
  g.save()
  g.beginPath()
  g.rect(0,horizon,w,depth)
  g.clip()
  glow(g, sun, horizon, .34 * w, '#ffaf6eff')
  g.restore()
  for (let i = 0; i < w * 1.28; i++) {
    const x = rand() * w, t = rand(), y = horizon + t * depth
    const len = rand() * (21 + 111 * t)
    const color = ['#ffbca851','#511c6440','#ffdebd63','#33217332'][i % 4]
    poly(g, [x - len * .57, y, x + len * .42, y - (.3 + t) * 1.4, x + len * .7, y, x, y + t * 1.8], color)
  }
  for (let i = 0; i < 480; i++) {
    const t = rand()
    const x = sun + (rand() + rand() - 1) * (w * .11 + t * 80)
    const y = horizon + t * depth
    const l = (rand() * 37 + 2) * (.81 + t)
    oval(g, x, y, l, rand() * 1.7 + .4, i % 3 === 0 ? '#ff943d85' : '#ffe09587')
  }
  for (let i = 0; i < 120; i++) {
    const y = horizon + rand() * depth
    oval(g, sun + (rand() + rand() - 1) * 85, y, rand() * 26 + 1, rand() + .6, '#ffffc5ed')
  }
  line(g, 0, horizon + 1, w, horizon + 1, '#ffd392', 1.4)
}

function boat(g, x, y, size) {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  line(g, 0, 0, 0, -41, '#5b375c', 1.6)
  poly(g, [-19, -3, -14, 2, 12, 2, 17, -3], '#532b56')
  poly(g, [-16, -6, -2, -40, -2, -6], '#fff7cb')
  poly(g, [2, -6, 2, -34, 14, -6], '#ffae82')
  oval(g, 0, 5, 19, 1.6, '#53316092')
  g.restore()
}

const near = ['#221335', '#291643', '#331846', '#a237606b']
const far = ['#462054', '#4d2257', '#502252', '#ff6b7957']

export function paintLandscape(canvas, w, h, compact) {
  const g = canvas.getContext('2d')
  const rand = randomSource(253)
  canvas.width = Math.round(w * Math.min(devicePixelRatio, 2))
  canvas.height = Math.round(h * Math.min(devicePixelRatio, 2))
  const scale = canvas.height / 1000, width = canvas.width / scale
  g.scale(scale, scale)
  const sun = width * (compact ? .77 : .707)
  const horizon = compact ? 349 : 420
  const deck = compact ? 515 : 565
  sky(g, width, sun, horizon, rand, compact)
  ridge(g, width, horizon, [[0,8],[.24,80],[.35,50],[.39,57],[.434,40],[.5,76],[.527,78],
    [.55,96],[.61,36],[.624,38],[.67,8],[.72,-10],[.76,16],[.79,9],[.86,62],[1,74]],
    gradient(g, horizon - 100, horizon, [[0,'#b5567c'],[1,'#ff9265']]), rand, 3)
  ridge(g, width, horizon, [[0,97],[.3,70],[.43,87],[.5,42],[.52,27],[.56,32],[.627,0],
    [.747,-20],[.861,51],[.875,46],[.94,110],[1,58]], '#a84d78', rand, 2.5)
  ridge(g, width, horizon, [[0,180],[.22,121],[.31,53],[.358,68],[.425,27],[.481,20],[.53,-8],
    [.77,-8],[.87,20],[.94,74],[1,86]], '#723463', rand, 4.6)
  glow(g, sun, horizon, width * .21, '#ffd54861', .14)
  sea(g, width, horizon, deck, sun, rand)
  boat(g, width * .815, horizon + 17, .78)
  if (!compact) boat(g, width * .565, horizon + 10, .44)
  g.save()
  g.beginPath()
  g.rect(0,0,width,horizon)
  g.clip()
  for (const [u, v, s] of [[.085,216,-.55],[.055,245,-.31],[.89,310,.27],[.934,240,.44],[.974,288,.36]]) {
    const size = s * Math.min(1, width / 1120)
    palm(g, width * u, horizon - Math.abs(size) * 422, size, 92, v, far)
  }
  g.restore()
  ridge(g, width, horizon + 19, [[0,91],[.083,52],[.23,-40],[.81,-36],[.9,22],[.951,46],[1,55]], '#512452', rand, 2.7)
  pier(g, width, deck, 1000, sun)
  const k = Math.min(1.02, width / 1590)
  palm(g, .021 * width, 115, 1.25 * k, -173, 75, near)
  palm(g, .967 * width, 92, -1.23 * k, -194, 71, near)
  foliage(g, 0, 1007, 1.36 * k, near)
  foliage(g, width, 1006, -1.02 * k, near)
  const shade = g.createLinearGradient(0, 0, width * .58, 0)
  shade.addColorStop(0, '#220c3b59')
  shade.addColorStop(1, '#42134300')
  g.fillStyle = shade
  g.fillRect(0, 0, width, 1000)
}

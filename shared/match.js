import { clamp, lerp, side, LIMIT, CONTACT, BALL, GOAL } from './court.js'

export const CHARGE = .78
export const PERFECT = .065
export const EARLY = .205
export const LATE = .135
const DEPTH = 1.66
const HEIGHT = .54
const neutral = () => ({x:0, depth:DEPTH})

// All times are monotonic seconds. A stroke is compact enough to send once
// over the network. Each player can sample its full trajectory every frame.
export function newMatch(now, cpu = null, first = 0) {
  return {
    phase:'serve', turn:first, first, started:now, score:[0,0], rally:0, best:0,
    cpu, shot:null, press:[null,null], lastX:[0,0], miss:null, winner:null,
    lastHit:null, seq:0, ai:cpu !== null && first === 1 ? cpuServe(now) : null
  }
}

export function charge(match, player, now) {
  const from = match.press[player]
  return from === null ? 0 : clamp((now - from)/CHARGE, 0, 1)
}

export function canAct(m, p) {
  return m.turn === p && !m.miss && (m.phase === 'flight' || m.phase === 'serve')
}

export function hold(m, p, now) {
  if (!canAct(m,p) || m.press[p] !== null) return false
  m.press[p] = now
  return true
}

function cpuServe(now) {
  return {hold:now+.45, release:now+.87, aim:{x:Math.random()*2-1,depth:DEPTH}}
}

function planCpu(m, now) {
  const s = m.shot
  const difficulty = m.cpu
  const reach = Math.abs(s.endX - m.lastX[1])/3.6
  const pressure = .16 * s.power + .16 * reach + (s.perfect ? .12 : 0) + Math.min(.2,m.rally*.025)
  const miss = (m.rally>1 || s.power>.66) && Math.random() < clamp(pressure - [.03,.19,.325][difficulty],.02,.64)
  const spread = [.138,.097,.069][difficulty]
  const delay = miss ? .34 : (Math.random()*2-1)*spread
  const power = [.22,.43,.68][difficulty] + .31*Math.random()
  m.ai = {
    hold:Math.max(now, s.end + delay - power*CHARGE),
    release:s.end + delay,
    aim:{ x:(Math.random()-.5)*[1.7,2.8,3.38][difficulty], depth:1.1 + Math.random()*1.18 }
  }
}

export function swing(m, p, now, aim = neutral(), grace = 0) {
  if (!canAct(m,p) || m.press[p] === null) return false
  const power = charge(m,p,now)
  m.press[p] = null
  const serving = m.phase === 'serve'
  // Account for a packet arriving late without treating measured network
  // delay as extra earliness when a player swings before contact.
  const raw = serving ? 0 : now - m.shot.end
  const error = raw > 0 ? Math.max(0,raw - grace) : raw
  const perfect = !serving && Math.abs(error) <= PERFECT
  if (error < -EARLY || error > LATE) {
    m.miss = { reason: error < 0 ? 'Too early' : 'Too late', time:now }
    return true
  }
  // An early release starts the swing. Finish the incoming arc before contact.
  m.incoming = !serving && now < m.shot.end ? m.shot : null
  if (m.incoming) now = m.incoming.end
  const launchX = serving ? 0 : m.shot.endX
  const x = clamp(Number.isFinite(aim?.x) ? aim.x : 0, -LIMIT, LIMIT)
  const depth = clamp(Number.isFinite(aim?.depth) ? aim.depth : DEPTH, 1, 2.34)
  const speed = power * (perfect || serving ? 1 : .85)
  const duration = Math.max(.69, 1.46 - .47*speed - .012*m.rally - (perfect?.09:0))
  const bounce = (CONTACT+depth)/(2*CONTACT)
  const endX = clamp(x+(x-launchX)*.12,-1.8,1.8)
  m.shot = {
    from:launchX, x, endX, bounce, depth, power:speed, perfect,
    start:now, end:now+duration, duration, arc: .96 - .37*speed + .21*(2-depth)
  }
  m.phase = 'flight'
  m.started = now
  m.lastX[p] = launchX
  m.turn = 1-p
  m.rally++
  m.best = Math.max(m.rally, m.best)
  m.lastHit = {p, now, perfect, serving}
  m.seq++
  m.ai = null
  if (m.cpu !== null && m.turn === 1) planCpu(m,now)
  return true
}

function award(m, now) {
  const winner = 1-m.turn
  m.score[winner]++
  m.phase = m.score[winner] >= GOAL ? 'over' : 'point'
  m.started = now
  m.winner = winner
  m.miss ??= {reason:m.press[m.turn] === null ? 'Missed' : 'Too late', time:now}
  m.press = [null,null]
  m.ai = null
  m.seq++
}

export function tick(m, now, grace = 0) {
  if (m.phase === 'point' && now >= m.started + 1.18) {
    const first = (m.first + Math.floor((m.score[0]+m.score[1])/2)) % 2
    Object.assign(m, {
      phase:'serve', turn:first, lastX:[0,0], shot:null, incoming:null, miss:null, started:now, rally:0,
      lastHit:null, winner:null, seq:m.seq+1,
    })
    if (m.cpu !== null && m.turn === 1) {
      m.ai = cpuServe(now)
    }
    return true
  }
  if (m.phase === 'flight' && now >= m.shot.end + LATE + grace) {
    award(m,now)
    return true
  }
  if (m.ai && canAct(m,1)) {
    if (now>=m.ai.hold) hold(m,1,m.ai.hold)
    if (now>=m.ai.release) return swing(m,1,m.ai.release,m.ai.aim)
  }
  return false
}

export function ballAt(m, now) {
  if (!m.shot) return {x:0,y:.61,z:2.66*side(m.turn)}
  const incoming = m.incoming && now < m.shot.start
  const direction = side(m.turn) * (incoming ? -1 : 1)
  const s = incoming ? m.incoming : m.shot
  const t = clamp((now - s.start) / s.duration, 0, 1.19)
  const bounced = t >= s.bounce
  const u = bounced ? (t-s.bounce)/(1-s.bounce) : t/s.bounce
  const x = bounced ? lerp(s.x,s.endX,u) : lerp(s.from,s.x,u)
  const z = (2*t-1)*direction*CONTACT
  const arc = bounced ? Math.min(.24,(1-s.bounce)*.57) : s.arc
  const y = (bounced ? lerp(BALL,HEIGHT,u) : lerp(HEIGHT,BALL,u)) + 4*arc*u*(1-u)
  return {x,y,z}
}

import { ballAt, charge, CHARGE, EARLY, LATE, canAct } from '../shared/match.js'
import { clamp, lerp, side } from '../shared/court.js'

export function projectMatch(m, me, aim, now, local, pressed, ownClock) {
  const s = m.shot
  const d = side(me)
  const t = s ? (now-s.start)/s.duration : 0
  const a = clamp(t*1.52,0,1)
  const pose = [me,1-me].map(i => {
    const following = s && i===m.turn
    const x = following ? lerp(m.lastX[i],s.endX,a*a*(3-2*a)) : m.lastX[i]
    const swingAt = m.miss && following ? m.miss.time : m.lastHit?.p===i ? m.lastHit.now : -1
    const power = (i === me && pressed !== null && canAct(m,i))
      ? clamp((ownClock - pressed)/CHARGE, 0, 1) : charge(m,i,now)
    return {x:d*x, swing:Math.max(0,1-Math.abs(now - swingAt - .055)/.235),power}
  })
  const ball = ballAt(m,now)
  ball.x *= d
  ball.z *= d
  let target = null
  if ((local || m.turn === me) && canAct(m,m.turn)) {
    const place = aim[m.turn]
    target = {x:place.x*d,z:-side(m.turn)*place.depth*d}
  }
  return {pose, ball, target, moving:!!s, hideBall:m.phase==='over'||m.phase==='point'}
}

export function cue(m, now) {
  return m.phase==='flight' && !m.miss && now >= m.shot.end-EARLY+.055 && now<=m.shot.end+LATE
}

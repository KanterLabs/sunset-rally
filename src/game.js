import { ballAt, sampleBall, charge, canAct } from '../shared/match.js'
import { CHARGE, EARLY, LATE, HOT, windowScale, size, landing, sudden } from '../shared/arcade.js'
import { clamp, lerp, side } from '../shared/court.js'

export function projectMatch(m,me,aim,now,local,pressed,ownClock,replay=false) {
  const s=m.shot, d=side(me)
  const pose=[me,1-me].map(i=>{
    const following=s && i===m.turn
    const t=following ? clamp(1-(s.end-now-.12)/(m.extra.length?.31:s.duration*.77),0,1) : 0
    const x=following ? lerp(m.lastX[i],s.endX,t*t*(3-2*t)) : m.lastX[i]
    const swingAt=m.miss && following ? m.miss.time : m.lastHit?.p===i ? m.lastHit.now : -1
    const held=i===me && pressed!==null && canAct(m,i) ? Math.max(0,ownClock-pressed)
      : m.press[i]!==null ? now-m.press[i] : 0
    const power=held ? clamp(held/CHARGE,0,1) : charge(m,i,now)
    return {x:d*x,swing:Math.max(0,1-Math.abs(now-swingAt-.055)/.235),power,held}
  })
  const mirror=pos=>({x:pos.x*d,y:pos.y,z:pos.z*d})
  const ball=mirror(ballAt(m,now))
  let target=null
  const held=pose[m.turn===me?0:1].held
  if ((local || m.turn===me) && canAct(m,m.turn)) {
    const place=landing(aim[m.turn],held)
    target={x:place.x*d,z:-side(m.turn)*place.depth*d}
  }
  const kits=m.kits || [0,0]
  const shot=s?.before && now<s.start ? s.before : s
  return {
    pose,ball,target,moving:!!s,hideBall:!replay && ['over','point'].includes(m.phase),
    extra:replay ? [] : m.extra.filter(a=>a.start<=now || a.before && a.id>0).map(a=>mirror(sampleBall(a,now))),
    size:size(m),super:shot?.super,perfect:shot?.perfect,
    overcharge:held>HOT, sudden:sudden(m), replay,
    gear:[kits[me],kits[1-me]], hitter:kits[shot?1-shot.receiver:m.turn],
  }
}
export function cue(m,now) {
  if (m.phase!=='flight' || m.miss) return false
  const scale=windowScale(m)
  return now>=m.shot.end-(EARLY-.055)*scale && now<=m.shot.end+LATE*scale
}

// Retain the last horizontal motion only. Stopping before release cancels spin.
export function createFlick() {
  let samples=[]
  return {
    push(x,time) {
      samples=samples.filter(s=>time-s.time<=.145)
      samples.push({x,time})
    },
    release(time) {
      const recent=samples.filter(s=>time-s.time<=.145)
      samples=[]
      if (recent.length<2 || time-recent.at(-1).time>.085) return 0
      const delta=recent.at(-1).x-recent[0].x
      return Math.abs(delta)<.047 ? 0 : clamp(delta*5.5,-1,1)
    }
  }
}

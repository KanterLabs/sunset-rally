import { BALL, CONTACT, HALF_LENGTH, HALF_WIDTH, HIT_HEIGHT as HEIGHT, NET_TOP, STEP_BACK, clamp, lerp, side } from './court.js'
import { CHARGE, landing } from './arcade.js'

export const SPACING=.47
const loft=(u,float)=>float ? 1-Math.pow(2*u-1,4) : 4*u*(1-u)
const height=(s,u)=>lerp(HEIGHT,BALL,u)+s.arc*loft(u,s.float)

// The preview and the simulation use the same arc. A flatter, harder
// drive needs more room beyond the net to clear the tape.
export function planShot(m,aim,held) {
  const {x,depth}=landing(aim,held)
  const fromZ=m.shot?.endZ ?? CONTACT
  const float=m.arena===4
  const power=clamp(held/CHARGE,0,1)
  const arc=Math.max(.31,.96-.37*power+.21*(2-depth))+(float?.45:0)
  const net=height({arc,float},fromZ/(fromZ+depth))
  const fault=Math.abs(x)>HALF_WIDTH ? 'Wide' : depth>HALF_LENGTH ? 'Long' : net-BALL<=NET_TOP ? 'Net' : null
  return {x,depth,fromZ,arc,float,fault}
}

export function trajectory(m,p,now,aim,held,perfect,special) {
  const plan=planShot(m,aim,held)
  const {x,depth,fromZ,fault}=plan
  const from=m.shot?.endX ?? 0
  const spin=clamp(Number.isFinite(aim?.spin)?aim.spin:0,-1,1)
  const speed=special?1:clamp(held/CHARGE,0,1)*(perfect || !m.shot ? 1 : .85)
  const speedup=Math.min(.4,.029*m.rally)
  const rush=(p===1 && m.boss===0) ? .13 : 0
  let duration=Math.max(.69,1.46-.47*speed-speedup-(perfect?.12:0)-(special?.23:0)+(plan.float?.19:0)-rush)
  // Step back for a deep bounce so even an end-line shot has a second arc.
  // A fault instead ends at the net or where the ball drops past the table.
  let endZ=Math.max(CONTACT,depth+STEP_BACK)
  if (fault) {
    endZ=fault==='Net' ? 0 : depth
    duration*=(fromZ+endZ)/(fromZ+CONTACT)
  } else if (m.extra.length) {
    duration=Math.max(duration,m.extra.at(-1).end+SPACING-now)
  }
  return {
    ...plan,id:m.seq+1,receiver:1-p,from,spin,perfect:perfect && !fault,super:special && !fault,power:speed,
    endX:fault ? x : clamp(x+(x-from)*.12+spin*.35,-HALF_WIDTH,HALF_WIDTH),endZ,
    start:now,end:now+duration,duration,bounce:fault ? null : (fromZ+depth)/(fromZ+endZ),
    before:m.shot && now===m.shot.end ? {...m.shot,before:null} : null
  }
}

export function sampleBall(shot,now) {
  const s=shot.before && now<shot.start ? shot.before : shot
  const t=clamp((now-s.start)/s.duration,0,1.19)
  const direction=side(s.receiver)
  if (s.fault==='Net' && t>=1) {
    const u=s.fromZ/(s.fromZ+s.depth)
    const age=now-s.end
    return {
      x:lerp(s.from,s.x,u)-s.spin*4*u*(1-u)*.68,
      y:Math.max(BALL,height(s,u)-age*2.8),z:-direction*age*1.35
    }
  }
  const z=lerp(-s.fromZ,s.endZ,t)*direction
  const bounced=s.bounce!==null && t>=s.bounce
  const u=bounced ? (t-s.bounce)/(1-s.bounce) : t*(s.fromZ+s.endZ)/(s.fromZ+s.depth)
  const bend=s.spin*4*u*(1-u)
  if (!bounced) return {x:lerp(s.from,s.x,u)-bend*.68,y:height(s,u),z}
  const arc=Math.min(.24,(1-s.bounce)*.57)
  const x=lerp(s.x,s.endX,u)+bend*.065
  const y=lerp(BALL,HEIGHT,u)+arc*loft(Math.min(1,u),s.float)
  return {x,y,z}
}

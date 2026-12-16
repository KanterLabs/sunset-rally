import { clamp, lerp, side, CONTACT, BALL, GOAL } from './court.js'
import {
  CHARGE, PERFECT, EARLY, LATE, COMBO, BOSSES, rules, stats, landing, windowScale, cpuServe, planCpu,
} from './arcade.js'
export { CHARGE, PERFECT, EARLY, LATE } from './arcade.js'

const HEIGHT=.54
const SPACING=.47
export function newMatch(now,cpu=null,first=0,options={}) {
  const boss=cpu!==null && Number.isInteger(options.boss) && BOSSES[options.boss] ? options.boss : null
  const config=boss===null ? rules(options) : {arena:BOSSES[boss].court,rule:0}
  return {
    ...config,boss,phase:'serve',turn:first,first,started:now,score:[0,0],rally:0,best:0,
    cpu,shot:null,extra:[],press:[null,null],lastX:[0,0],miss:null,winner:null,
    combo:[0,0],stats:[stats(),stats()],lastHit:null,seq:0,
    ai:cpu!==null && first===1 ? cpuServe(now,boss) : null
  }
}
export function charge(m,p,now) {
  return m.press[p]===null ? 0 : clamp((now-m.press[p])/CHARGE,0,1)
}
export function canAct(m,p) {
  return m.turn===p && !m.miss && (m.phase==='flight' || m.phase==='serve')
}
export function hold(m,p,now) {
  if (!canAct(m,p) || m.press[p]!==null) return false
  m.press[p]=now
  return true
}

function trajectory(m,p,now,aim,power,held,perfect,special) {
  const from=m.shot?.endX ?? 0
  const {x,depth}=landing(aim,held)
  const spin=clamp(Number.isFinite(aim?.spin)?aim.spin:0,-1,1)
  const speed=special?1:power*(perfect || !m.shot ? 1 : .85)
  const speedup=Math.min(.37,.024*m.rally)
  const gravity=m.arena===4 ? .19 : 0
  const rush=(p===1 && m.boss===0) ? .13 : 0
  let duration=Math.max(.69,1.46-.47*speed-speedup-(perfect?.12:0)-(special?.23:0)+gravity-rush)
  // A three-ball rally is a queue of independent trajectories. Leave time
  // to tap for each ball, even when two players return at different speeds.
  if (m.extra.length) duration=Math.max(duration,m.extra.at(-1).end+SPACING-now)
  const incoming=m.shot && now===m.shot.end ? {...m.shot,before:null} : null
  return {
    id:m.seq+1, receiver:1-p, from,x,depth,spin,perfect,super:special,power:speed,
    endX:clamp(x+(x-from)*.12+spin*.35,-1.8,1.8),
    start:now,end:now+duration,duration,bounce:(CONTACT+depth)/(2*CONTACT),
    arc:.96-.37*speed+.21*(2-depth)+gravity*2.35, float:m.arena===4,
    before:incoming
  }
}
function queue(m,shot) {
  m.extra.push(shot)
  if ((m.rule===1 || m.rule===3) && m.rally===2) {
    const lanes=[-1.42,0,1.42].sort((a,b)=>Math.abs(b-shot.x)-Math.abs(a-shot.x))
    for (const [i,x] of lanes.slice(0,2).entries()) {
      const delay=(i+1)*SPACING
      m.extra.push({...shot, id:-1-i, x,endX:x,spin:0,arc:shot.arc+.12*(i+1),
        end:shot.end+delay,duration:shot.duration+delay})
    }
  }
  m.shot=m.extra.shift()
  m.turn=m.shot.receiver
}
export function swing(m,p,time,aim={},grace=0) {
  if (!canAct(m,p) || m.press[p]===null) return false
  const held=time-m.press[p], power=charge(m,p,time)
  m.press[p]=null
  const serving=m.phase==='serve'
  const raw=serving ? 0 : time-m.shot.end
  const error=raw>0 ? Math.max(0,raw-grace) : raw
  const scale=windowScale(m)
  const perfect=!serving && Math.abs(error)<=PERFECT*scale
  if (error < -EARLY*scale || error>LATE*scale) {
    m.miss={reason:error<0?'Too early':'Too late',time}
    return true
  }
  const now=raw<0?m.shot.end:time
  if (!serving) m.combo[p]=perfect?m.combo[p]+1:0
  const special=m.combo[p]===COMBO
  if (special) m.combo[p]=0
  const shot=trajectory(m,p,now,aim,power,held,perfect,special)
  m.phase='flight'
  m.started=now
  m.lastX[p]=shot.from
  m.rally++
  m.best=Math.max(m.rally,m.best)
  const record=m.stats[p]
  record.hits++
  if (perfect) record.perfect++
  if (special) record.supers++
  if (Math.abs(shot.spin)>.32) record.spins++
  if (Math.abs(shot.x)>1.27 && shot.depth>=1.85) record.corners++
  // Average horizontal speed in arcade units, with one world unit = 1 metre.
  const speed=Math.round(3.6*Math.hypot(2*CONTACT,shot.endX-shot.from)/shot.duration)
  record.fastest=Math.max(record.fastest,speed)
  m.lastHit={p,now,perfect,special,serving,id:shot.id,speed}
  m.seq++
  queue(m,shot)
  m.ai=m.cpu!==null && m.turn===1 ? planCpu(m,now) : null
  return true
}
function award(m,now) {
  const winner=1-m.turn
  m.score[winner]++
  const lost=m.stats[m.turn]
  lost.deficit=Math.max(lost.deficit,m.score[winner]-m.score[m.turn])
  m.phase=m.score[winner]>=GOAL?'over':'point'
  m.started=now
  m.winner=winner
  m.miss ??= {reason:m.press[m.turn]===null?'Missed':'Too late',time:now}
  m.press=[null,null]
  m.ai=null
  m.seq++
}
export function tick(m,now,grace=0) {
  if (m.phase==='point' && now>=m.started+1.28) {
    const first=(m.first+Math.floor((m.score[0]+m.score[1])/2))%2
    Object.assign(m,{
      phase:'serve',turn:first,lastX:[0,0],shot:null,extra:[],combo:[0,0],
      miss:null,started:now,rally:0,lastHit:null,winner:null,seq:m.seq+1,
    })
    if (m.cpu!==null && first===1) m.ai=cpuServe(now,m.boss)
    return true
  }
  if (m.phase==='flight' && now>=m.shot.end+LATE*windowScale(m)+grace) {
    award(m,now)
    return true
  }
  if (m.ai && canAct(m,1)) {
    if (now>=m.ai.hold) hold(m,1,m.ai.hold)
    if (now>=m.ai.release) return swing(m,1,m.ai.release,m.ai.aim)
  }
  return false
}

export function sampleBall(shot,now) {
  const s=shot.before && now<shot.start ? shot.before : shot
  const t=clamp((now-s.start)/s.duration,0,1.19)
  const bounced=t>=s.bounce
  const u=bounced?(t-s.bounce)/(1-s.bounce):t/s.bounce
  const bend=s.spin*4*u*(1-u)
  const x=bounced ? lerp(s.x,s.endX,u)+bend*.065 : lerp(s.from,s.x,u)-bend*.68
  const z=(2*t-1)*side(s.receiver)*CONTACT
  const arc=bounced ? Math.min(.24,(1-s.bounce)*.57) : s.arc
  const loft=s.float ? 1-Math.pow(2*u-1,4) : 4*u*(1-u)
  const y=(bounced?lerp(BALL,HEIGHT,u):lerp(HEIGHT,BALL,u))+arc*loft
  return {x,y,z}
}
export function ballAt(m,now) {
  return m.shot ? sampleBall(m.shot,now) : {x:0,y:.61,z:2.66*side(m.turn)}
}

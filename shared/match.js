import { clamp, side, CONTACT, GOAL } from './court.js'
import { sampleBall, trajectory, SPACING } from './flight.js'
import {
  CHARGE, PERFECT, EARLY, LATE, COMBO, BOSSES, rules, stats, windowScale, releaseGrade, cpuServe, planCpu,
} from './arcade.js'
export { sampleBall, CHARGE, PERFECT, EARLY, LATE }

export function newMatch(now,cpu=null,first=0,options={}) {
  const boss=cpu!==null && Number.isInteger(options.boss) && BOSSES[options.boss] ? options.boss : null
  const config=boss===null ? rules(options) : {arena:BOSSES[boss].court,rule:0}
  return {
    ...config,boss,phase:'serve',turn:first,first,started:now,score:[0,0],rally:0,best:0,
    cpu,shot:null,extra:[],press:[null,null],lastX:[0,0],lastZ:[CONTACT,CONTACT],miss:null,winner:null,
    combo:[0,0],stats:[stats(),stats()],lastHit:null,seq:0,
    ai:cpu!==null && first===1 ? cpuServe(now,boss) : null
  }
}
export function charge(m,p,now) {
  return m.press[p]===null ? 0 : clamp((now-m.press[p])/CHARGE,0,1)
}
export function canAct(m,p) {
  return m.turn===p && !m.miss && !m.shot?.fault && (m.phase==='flight' || m.phase==='serve')
}
export function hold(m,p,now) {
  if (!canAct(m,p) || m.press[p]!==null) return false
  m.press[p]=now
  return true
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
  const held=time-m.press[p]
  m.press[p]=null
  const serving=m.phase==='serve'
  const raw=serving ? 0 : time-m.shot.end
  const error=raw>0 ? Math.max(0,raw-grace) : raw
  const grade=releaseGrade(m,error)
  // Save the judged offset before an accepted early swing is moved to contact.
  // In online games both players get the same latency-adjusted result.
  const timingMs=Math.round(error*1000)
  const perfect=!serving && grade==='perfect'
  if (grade==='early' || grade==='late') {
    m.miss={reason:error<0?'Too early':'Too late',time,timingMs}
    return true
  }
  const now=raw<0?m.shot.end:time
  if (!serving) m.combo[p]=perfect?m.combo[p]+1:0
  const special=m.combo[p]===COMBO
  if (special) m.combo[p]=0
  const shot=trajectory(m,p,now,aim,held,perfect,special)
  m.phase='flight'
  m.started=now
  m.lastX[p]=shot.from
  m.lastZ[p]=shot.fromZ
  // Average horizontal speed in km/h, with one world unit = 1 metre.
  const speed=Math.round(3.6*Math.hypot(shot.fromZ+shot.endZ,shot.endX-shot.from)/shot.duration)
  m.lastHit={p,now,perfect:shot.perfect,special:shot.super,serving,id:shot.id,speed}
  if (!serving && !shot.fault) m.lastHit.timingMs=timingMs
  m.seq++
  // A bad placement ends the whole exchange, including a three-ball wave.
  // Keep the failed trajectory for playback, without awarding hit bonuses.
  if (shot.fault) {
    m.combo[p]=0
    m.extra=[]
    m.shot=shot
    m.turn=shot.receiver
    m.ai=null
    return true
  }
  m.rally++
  m.best=Math.max(m.rally,m.best)
  const record=m.stats[p]
  record.hits++
  if (perfect) record.perfect++
  if (special) record.supers++
  if (Math.abs(shot.spin)>.32) record.spins++
  if (Math.abs(shot.x)>1.27 && shot.depth>=1.85) record.corners++
  record.fastest=Math.max(record.fastest,speed)
  queue(m,shot)
  m.ai=m.cpu!==null && m.turn===1 ? planCpu(m,now) : null
  return true
}
function award(m,now) {
  const loser=m.shot.fault ? 1-m.turn : m.turn
  const winner=1-loser
  m.score[winner]++
  const lost=m.stats[loser]
  lost.deficit=Math.max(lost.deficit,m.score[winner]-m.score[loser])
  m.phase=m.score[winner]>=GOAL?'over':'point'
  m.started=now
  m.winner=winner
  m.miss ??= {reason:m.shot.fault ?? (m.press[loser]===null?'Missed':'Too late'),time:now}
  m.press=[null,null]
  m.ai=null
  m.seq++
}
export function tick(m,now,grace=0) {
  if (m.phase==='point' && now>=m.started+1.28) {
    const first=(m.first+Math.floor((m.score[0]+m.score[1])/2))%2
    Object.assign(m,{
      phase:'serve',turn:first,lastX:[0,0],lastZ:[CONTACT,CONTACT],shot:null,extra:[],combo:[0,0],
      miss:null,started:now,rally:0,lastHit:null,winner:null,seq:m.seq+1,
    })
    if (m.cpu!==null && first===1) m.ai=cpuServe(now,m.boss)
    return true
  }
  if (m.phase==='flight' && now>=m.shot.end+(m.shot.fault ? .15 : LATE*windowScale(m)+grace)) {
    award(m,now)
    return true
  }
  if (m.ai && canAct(m,1)) {
    if (now>=m.ai.hold) hold(m,1,m.ai.hold)
    if (now>=m.ai.release) return swing(m,1,m.ai.release,m.ai.aim)
  }
  return false
}

export function ballAt(m,now) {
  return m.shot ? sampleBall(m.shot,now) : {x:0,y:.61,z:2.66*side(m.turn)}
}

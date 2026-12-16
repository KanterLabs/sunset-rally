import { AIM_WIDTH, AIM_DEPTH, clamp } from './court.js'

export const COURTS = ['Sunset Pier','Tokyo Rooftop','Azure Yacht','Lava Summit','Orbit Station','Rainy Street']
export const RULES = [
  ['Classic','One ball, full-size paddles.'],
  ['Multi-ball','Three live balls after the first return. Tap for each gold ring. One miss ends the point.'],
  ['Tiny paddles','Each hit shrinks the paddles and tightens the timing window.'],
  ['Chaos','Play all three balls with shrinking paddles.'],
]
export const BOSSES = [
  {name:'Kiko', court:1, style:'Rushes the net with quick drives.', color:'#ff63bd', icon:'Zap'},
  {name:'Pearl', court:2, style:'Alternates corners and changes pace.', color:'#64edf0', icon:'Waves'},
  {name:'Blaze', court:3, style:'Hammers full-power smashes.', color:'#ff8951', icon:'Flame'},
  {name:'Nova', court:4, style:'Bends long, floating shots into the corners.', color:'#bc9aff', icon:'Orbit'},
  {name:'Jett', court:5, style:'Mixes short spins and deep drives.', color:'#84e09a', icon:'CloudRain'},
]
export const EMOTES = ['Nice shot!', 'Wow!', 'So close!', 'Good game!']
export const CHARGE = .78
export const HOT = 1.02
export const EARLY = .17
export const LATE = .112
export const PERFECT = .05
export const COMBO = 3

export function rules(options = {}) {
  const index = (v,list) => Number.isInteger(v) && list[v] ? v : 0
  return { arena:index(options?.arena,COURTS), rule:index(options?.rule,RULES) }
}
export const kit = x => Number.isInteger(x) && x>=0 && x<8 ? x : 0
export const size = m => m.rule>=2 ? Math.max(.48,1-.054*m.rally) : 1
export const windowScale = m => (.46+.54*size(m)) *
  (m.cpu===0 ? 1.2 : 1-clamp((m.rally-3)*.018,0,.18))
export function releaseGrade(m,error) {
  const scale=windowScale(m)
  if (error < -EARLY*scale) return 'early'
  if (error > LATE*scale) return 'late'
  return Math.abs(error)<=PERFECT*scale ? 'perfect':'good'
}
export const sudden = m => m.score[0]===4 && m.score[1]===4
export const currentShots = m => m.shot ? [m.shot,...m.extra] : []
export const latest = m => currentShots(m).find(s=>s.id===m.lastHit?.id)
export const stats = () => ({ fastest:0, deficit:0, corners:0, spins:0, perfect:0, supers:0, hits:0 })

// After a brief full-power window the reticle drifts, and the ball follows it.
// Use the same function on the court and on the authoritative server.
export function landing(aim, held) {
  const x = Number.isFinite(aim?.x) ? aim.x : 0
  const z = Number.isFinite(aim?.depth) ? aim.depth : 1.66
  const age = Math.max(0,held-HOT)
  const drift = Math.min(1,age*2.3)
  return {
    x:clamp(x+drift*Math.sin(age*13)*.73,-AIM_WIDTH,AIM_WIDTH),
    depth:clamp(z+drift*Math.cos(age*9)*.54,0,AIM_DEPTH),
  }
}

export function cpuServe(now, boss) {
  const aim = bossAim(boss,0)
  return {hold:now+.45, release:now+(boss===2?1.22:.87), aim:aim ?? {x:Math.random()*2-1,depth:1.66}}
}

function bossAim(id, count) {
  const dir = count%2 ? -1 : 1
  switch (id) {
    case 0: return {x:1.05*dir,depth:1.36}
    case 1: return {x:1.66*dir,depth:dir>0?2.29:1.1}
    case 2: return {x:(Math.random()-.5)*1.8,depth:2.32}
    case 3: return {x:dir*1.4,depth:1.4,spin:dir}
    case 4: return {x:dir*(.72+Math.random()*.9),depth:dir>0?1.02:2.34,spin:dir>0?-.98:.17}
  }
}

export function planCpu(m, now) {
  const s=m.shot, difficulty=m.cpu, n=m.stats[1].hits
  const reach=Math.abs(s.endX-m.lastX[1])/3.6
  // Stretching the CPU or hitting the lines is worth the risk. Soft shots
  // down the middle give Normal and Hard an easy attacking opportunity.
  const placement=clamp((Math.abs(s.x)-1.28)*.19,0,.12)+clamp((s.depth-2.4)*.1,0,.09)
  const pressure=.16*s.power+.16*reach+placement+(s.perfect?.12:0)+Math.min(.2,m.rally*.025)
    +Math.abs(s.spin)*.075+(s.super?.23:0)+(1-size(m))*.14
  const defense=m.boss===null ? [.03,.26,.39][difficulty] : [.16,.21,.25,.29,.34][m.boss]
  const miss=(m.rally>1 || s.power>.66) && Math.random()<clamp(pressure-defense,.02,.64)
  const spread=[.118,.079,.047][difficulty]*windowScale(m)
  const delay=miss?.34:(Math.random()*2-1)*spread
  const attack=difficulty>0 && Math.abs(s.x)<.8 && s.depth<2.4
  const power=m.boss===null ? Math.min(1,[.22,.5,.73][difficulty]+.3*Math.random()+(attack?.24:0)) :
    [.87,n%2?.88:.26,1,.59,n%2?.99:.38][m.boss]
  return {
    hold:Math.max(now,s.end+delay-power*CHARGE),
    release:s.end+delay,
    aim:bossAim(m.boss,n) ?? {x:(Math.random()-.5)*[1.7,3.1,3.65][difficulty],
      depth:attack ? 2.55+Math.random()*.6 : .95+Math.random()*1.6}
  }
}

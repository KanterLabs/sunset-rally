import test from 'node:test'
import assert from 'node:assert/strict'
import { HALF_LENGTH, HIT_HEIGHT, STEP_BACK } from '../shared/court.js'
import { PERFECT, windowScale } from '../shared/arcade.js'
import { hold, newMatch, swing, sampleBall } from '../shared/match.js'
import { projectMatch, returnTiming, touchAim } from '../src/game.js'
import { playFrame, PLAY_DISTANCE, thumbY } from '../src/world/framing.js'
import { renderScale } from '../src/world/resolution.js'

function incoming(first=0,rule=0,aim={x:1.5,depth:3.3,spin:.8}) {
  const m=newMatch(0,null,first,{rule})
  hold(m,first,0)
  swing(m,first,.5,aim)
  return m
}
const close=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' vs '+y)

test('isolated stalls keep full resolution and sustained slow frames recover without oscillation',()=>{
  const sample=renderScale()
  assert.equal(sample(2),1)
  for(let i=0;i<39;i++) assert.equal(sample(.016),1)
  for(let i=0;i<10;i++) sample(.06)
  const reduced=sample(.016)
  assert(reduced<1)
  for(let i=0;i<100;i++) assert.equal(sample(.033),reduced)
  for(let i=0;i<210;i++) sample(.016)
  assert.equal(sample(.016),1)
})

test('touch layouts clear both thumbs even at the deepest legal contact',()=>{
  for (const [w,h] of [[320,568],[390,844],[720,960],[844,390],[568,320],[1180,820]]) {
    for (const shared of [false,true]) {
      const {center,tilt,focal}=playFrame(w,h,true,shared)
      const thumb=thumbY(w,h)
      for (const far of shared?[false,true]:[false]) {
        const sign=far?-1:1
        const m=incoming(far?0:1)
        const {x,y,z}=sampleBall(m.shot,m.shot.end)
        const sin=Math.sin(tilt),cos=Math.cos(tilt)
        const zoom=focal/(PLAY_DISTANCE-z*cos-y*sin)
        const screenY=center*h+zoom*(z*sin-y*cos)
        assert(w/2-Math.abs(zoom*x)>=22)
        const rest=far?1-thumb:thumb
        assert((rest*h-screenY)*sign>=Math.min(44,.135*h))
        close(touchAim(.5,rest,far,thumb).depth,1.7)
        assert(touchAim(.5,rest-.09*sign,far,thumb).depth>HALF_LENGTH)
        close(touchAim(.5,rest+.09*sign,far,thumb).depth,0)
      }
    }
  }
  assert.deepEqual(playFrame(1024,640,false,true),{tilt:.56,focal:640*1.34,center:.473})
})

test('the ring meets the ball at contact on both screens and stays off serves, faults and replays',()=>{
  assert.equal(returnTiming(newMatch(0),0,0),null)
  assert.equal(returnTiming(incoming(0,0,{x:2.5}),1,1),null)
  for (const first of [0,1]) {
    const m=incoming(first)
    const {end}=m.shot
    const view=(me,local,replay)=>projectMatch(m,me,[{},{}],end,local,null,end,replay)
    assert.equal(view(first,false,false).timing,null)
    assert.equal(view(1-first,false,true).timing,null)
    assert.equal(returnTiming(m,1-first,end-.7),null)
    assert.equal(returnTiming(m,1-first,end+.12),null)
    for (const v of [view(1-first,false,false),view(0,true,false)]) {
      const {timing,ball}=v
      close(timing.x,ball.x)
      close(timing.y,HIT_HEIGHT)
      close(timing.z,ball.z)
      close(Math.abs(timing.z),HALF_LENGTH+STEP_BACK)
      close(timing.scale,1)
      assert.equal(timing.grade,'perfect')
    }
    assert(returnTiming(m,1-first,end-.2).scale>1)
    assert(returnTiming(m,1-first,end+.07).scale<1)
  }
})

test('the countdown and actual swing agree through changes in rally length and paddle size',()=>{
  for (const rule of [0,2]) for (const rally of [1,15]) {
    for (const [offset,grade] of [[-.18,'early'],[-.09,'good'],[PERFECT-.001,'perfect'],[.08,'good'],[.13,'late']]) {
      const m=incoming(1,rule)
      m.rally=rally
      const delta=offset*windowScale(m)
      const t=m.shot.end+delta
      const info=returnTiming(m,0,t)
      assert.equal(info?.grade,grade==='late'?undefined:grade)
      hold(m,0,t-.5)
      swing(m,0,t)
      assert.equal((m.miss??m.lastHit).timingMs,Math.round(delta*1000))
      assert.equal(!!m.miss,grade==='early'||grade==='late')
      assert.equal(m.lastHit.perfect,grade==='perfect')
    }
  }
})

test('judged timing preserves early releases, accounts for network transit and excludes faults',()=>{
  for(const [delta,latency,result] of [[-.085,.11,-85],[.09,.08,10],[.03,.09,0]]) {
    const m=incoming()
    assert.equal(m.lastHit.timingMs,undefined)
    const t=m.shot.end+delta
    hold(m,1,t-.4)
    swing(m,1,t,{},latency)
    assert.equal(m.lastHit.timingMs,result)
  }
  const m=incoming()
  hold(m,1,m.shot.start)
  swing(m,1,m.shot.end,{depth:4.1})
  assert.equal(m.lastHit.timingMs,undefined)
  assert.equal(m.lastHit.perfect,false)
})

test('multiball advances the ring to the next return',()=>{
  const m=incoming(0,1)
  hold(m,1,m.shot.end-.2)
  swing(m,1,m.shot.end)
  const [next]=m.extra
  hold(m,0,m.shot.end-.2)
  swing(m,0,m.shot.end)
  const ring=returnTiming(m,0,next.end)
  close(ring.x,next.endX)
  close(ring.z,next.endZ)
  close(ring.scale,1)
})

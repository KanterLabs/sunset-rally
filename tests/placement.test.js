import test from 'node:test'
import assert from 'node:assert/strict'
import { BALL, CONTACT, HALF_LENGTH, HALF_WIDTH, NET_TOP, side } from '../shared/court.js'
import { CHARGE, HOT, planCpu, windowScale } from '../shared/arcade.js'
import { newMatch, hold, swing, canAct, tick, sampleBall } from '../shared/match.js'
import { cue, projectMatch, touchAim } from '../src/game.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' versus '+b)
function shoot(m,aim={},held=.4) {
  const t=m.shot?.end ?? m.started+held
  const p=m.turn
  assert(hold(m,p,t-held))
  const view=projectMatch(m,p,[aim,aim],t,false,t-held,t)
  assert(swing(m,p,t,aim))
  const s=m.shot
  close(view.target.x,s.x*side(p))
  close(view.target.z,-s.depth)
  assert.equal(view.target.fault,s.fault)
  return s
}

test('lines count and the paddle steps back to return deep drives on both sides',()=>{
  for (const arena of [0,4]) {
    const m=newMatch(0,null,0,{arena})
    for(const depth of [HALF_LENGTH,CONTACT,3.29,HALF_LENGTH,.9]) {
      const x=side(m.turn)*HALF_WIDTH
      const previous=m.shot
      const s=shoot(m,{x,depth,spin:-1},CHARGE)
      assert.equal(s.fault,null)
      assert(s.bounce>0 && s.bounce<1)
      assert(s.endZ>depth)
      const at=t=>sampleBall(s,s.start+t*s.duration)
      if (previous) {
        const end=sampleBall(previous,previous.end)
        for(const axis of ['x','y','z']) close(at(0)[axis],end[axis])
      }
      assert(at(s.fromZ/(s.fromZ+s.endZ)).y>BALL+NET_TOP)
      close(at(s.bounce).x,x)
      close(at(s.bounce).y,BALL)
      close(at(s.bounce).z,side(m.turn)*depth)
      close(at(1).z,side(m.turn)*s.endZ)
      close(at(1).y,.54)
    }
  }
})

test('wide and long serves drop past the edge without a bounce, cue or return',()=>{
  for (const first of [0,1]) for(const [fault,aim] of [
    ['Wide',{x:HALF_WIDTH+.001,depth:2}],
    ['Wide',{x:-2.3,depth:2.8,spin:1}],
    ['Wide',{x:3,depth:0}],
    ['Long',{x:.7,depth:HALF_LENGTH+.001}],
    ['Long',{depth:4.5}]
  ]) {
    const m=newMatch(0,null,first)
    const s=shoot(m,aim)
    assert.equal(s.fault,fault)
    assert.equal(s.bounce,null)
    const impact=sampleBall(s,s.end)
    close(impact.y,BALL)
    close(impact.z,side(m.turn)*aim.depth)
    close(impact.x,aim.x ?? 0)
    assert(sampleBall(s,s.end+.07).y<BALL)
    assert(!canAct(m,m.turn))
    assert(!cue(m,s.end))
    assert(!hold(m,m.turn,s.start))
    assert(!swing(m,m.turn,s.end))
    assert(!tick(m,s.end-.01))
    tick(m,s.end+.16,.16)
    assert.equal(m.miss.reason,fault)
    assert.equal(m.winner,1-first)
    assert.equal(m.stats[first].deficit,1)
    assert.equal(m.stats[first].corners,0)
    assert.equal(m.rally,0)
    assert(!tick(m,s.end+.35))
    assert.equal(m.score[1-first],1)
    tick(m,s.end+1.5)
    assert(canAct(m,first))
  }
})

test('a soft drop clears the net where a hard drive clips the tape',()=>{
  const aim={x:.7,depth:.3}
  const soft=shoot(newMatch(0),aim,.08)
  assert.equal(soft.fault,null)
  const m=newMatch(0,1)
  const hard=shoot(m,aim,CHARGE)
  assert.equal(hard.fault,'Net')
  assert.equal(m.ai,null)
  const atNet=sampleBall(hard,hard.end)
  close(atNet.z,0)
  assert(atNet.y<=NET_TOP+BALL)
  assert(sampleBall(hard,hard.end+.1).z>0)
  assert(tick(m,hard.end+.16))
  assert.deepEqual(m.score,[0,1])
})

test('overcharging can drift out, but perfect timing cannot rescue an illegal shot',()=>{
  const m=newMatch(0)
  const s=shoot(m,{x:1.9,depth:2},HOT+.14)
  assert.equal(s.fault,'Wide')
  const match=newMatch(0)
  shoot(match)
  match.score=[4,4]
  match.combo[1]=2
  const before={...match.stats[1]}
  const out=shoot(match,{x:-2.2,depth:2,spin:1})
  assert.deepEqual(match.stats[1],before)
  assert(!out.super && !out.perfect)
  assert.equal(match.best,1)
  tick(match,out.end+.2)
  assert.equal(match.phase,'over')
  assert.deepEqual(match.score,[5,4])
  const replay=projectMatch(match,1,[],out.end,false,null,out.end,1)
  assert(!replay.hideBall)
  close(replay.ball.x,2.2)
})

test('a bad return ends all three balls and awards one point in either multiball mode',()=>{
  for (const rule of [1,3]) {
    const m=newMatch(0,null,0,{rule})
    shoot(m)
    shoot(m)
    assert.equal(m.extra.length,2)
    const s=shoot(m,{depth:3.8})
    assert.equal(m.extra.length,0)
    assert.equal(s.fault,'Long')
    tick(m,s.end+.2)
    tick(m,s.end+.6)
    assert.deepEqual(m.score,[0,1])
  }
})

test('the timing window tightens in rallies and the CPU attacks the middle',t=>{
  t.mock.method(Math,'random',()=>.5)
  const m=newMatch(0,1)
  shoot(m)
  const early=windowScale(m)
  m.rally=15
  assert(windowScale(m)<early)
  assert(windowScale(newMatch(0,0))>early)
  const middle=planCpu(m,0)
  m.shot.x=1.8
  const corner=planCpu(m,0)
  assert(middle.aim.depth>corner.aim.depth)
  assert(middle.release-middle.hold>corner.release-corner.hold)
})

test('both touch zones can target the center, net and outside either line',()=>{
  for (const far of [false,true]) {
    const aim=(x,y)=>touchAim(x,far?1-y:y,far)
    close(aim(.5,.75).depth,1.7)
    assert(aim(.05,.75).x<-HALF_WIDTH && aim(.95,.75).x>HALF_WIDTH)
    assert(aim(.5,.55).depth>HALF_LENGTH)
    assert.equal(aim(.5,.98).depth,0)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { match, move, step, DT, target, WIN, R, PUCK, W, H } from '../shared/hockey.js'

function play(m,s) {
  for(let i=0;i<Math.round(s/DT);i++) step(m)
}
function active() {
  const m=match()
  m.phase='live'
  m.players.forEach(p=>{p.x=p.tx=3.8})
  return m
}

test('mallets stay on their own side, reject malformed input and cannot teleport',()=>{
  const m=match()
  for(const side of [0,1]){
    move(m,side,{x:900,y:0,held:true})
    step(m)
    const p=m.players[side]
    assert.ok(p.x>0 && p.x<.25)
    assert.equal(p.tx,W-R)
    assert.equal(p.ty,(side?-1:1)*R)
    const snapshot=structuredClone(m)
    for(const x of [null,undefined,Infinity,NaN,[],{}])move(m,side,{x,y:0})
    assert.deepEqual(m,snapshot)
  }
  assert.deepEqual(target(1,2,5),{x:-2,y:-5})
})

test('a rail rebound keeps speed, never tunneling through a wall or end rail',()=>{
  const m=active()
  Object.assign(m.puck,{x:W-PUCK-.025,y:-1,vx:26,vy:-6})
  play(m,.025)
  assert.ok(m.puck.vx < -21 && m.puck.x<W-PUCK)
  Object.assign(m.puck,{x:2.8,y:H-PUCK-.02,vx:0,vy:30})
  play(m,.04)
  assert.ok(m.puck.vy<0)
  assert.deepEqual(m.score,[0,0])
})
test('shots off the inner goal post reflect, and centered shots score once per crossing',()=>{
  const m=active()
  Object.assign(m.puck,{x:1.68,y:7,vx:0,vy:20})
  play(m,.15)
  assert.ok(m.puck.vy<0)
  Object.assign(m.puck,{x:0,y:-7,vx:0,vy:-24})
  play(m,.16)
  assert.deepEqual(m.score,[1,0])
  assert.equal(m.phase,'goal')
  play(m,3.0)
  assert.equal(m.phase,'live')
  assert.deepEqual(m.score,[1,0])
  assert.ok(m.puck.vy<0)
})
test('moving into a puck hits it, charging boosts speed and starts a cooldown',()=>{
  function shot(held) {
    const m=active()
    move(m,0,{x:0,y:6,held})
    play(m,.87)
    Object.assign(m.puck,{x:0,y:4.72,vx:0,vy:5})
    play(m,.08)
    assert.equal(m.rally,1)
    assert.ok(m.puck.vy<0)
    return m
  }
  const base=shot(false),boost=shot(true)
  assert.ok(boost.puck.vy<base.puck.vy-5)
  assert.ok(boost.players[0].cool>0 && boost.players[0].charge===0)
  assert.equal(boost.event.kind,'slam')
})
test('match point is final and independent sessions reset',()=>{
  const m=active()
  m.score=[WIN-1,WIN-1]
  Object.assign(m.puck,{x:0,y:H,vx:0,vy:19})
  play(m,.2)
  assert.equal(m.phase,'over')
  const snapshot=structuredClone(m)
  play(m,4)
  assert.deepEqual(m,snapshot)
  assert.deepEqual(m.score,[WIN-1,WIN])
  assert.deepEqual(match().score,[0,0])
})
test('autonomous play scores at every CPU setting and never leaves the table',()=>{
  for(const level of [0,1,2]){
    const m=match(level)
    move(m,0,{x:4,y:7,held:false})
    let seed=5
    for(let i=0;i<90/DT && m.phase!=='over';i++){
      step(m,()=>((seed=seed*16807%2147483647)/2147483647))
      assert.ok(Math.abs(m.puck.x)<=W && Math.abs(m.puck.y)<=H+1)
      assert.ok(m.players[1].y<=-R)
    }
    assert.ok(m.score[1]>=2)
  }
})

test('a puck squeezed into either corner escapes instead of scoring repeated impacts',()=>{
  for(const side of [-1,1])for(const end of [-1,1]){
    const m=active(),p=m.players[end>0?0:1]
    p.x=p.tx=side*(W-R)
    p.y=p.ty=end*(H-R)
    Object.assign(m.puck,{x:side*(W-PUCK),y:end*(H-PUCK),vx:-4*side,vy:-10*end})
    play(m,.42)
    assert.ok(m.rally<3)
    assert.ok(Math.hypot(m.puck.x-p.x,m.puck.y-p.y)>R+PUCK)
  }
})

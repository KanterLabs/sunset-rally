import test from 'node:test'
import assert from 'node:assert/strict'
import {newMatch, swing, tick, charge, hold, ballAt, CHARGE, EARLY, LATE, PERFECT} from '../shared/match.js'
import {BALL, CONTACT, GOAL, AIM_DEPTH, AIM_WIDTH} from '../shared/court.js'
import {projectMatch} from '../src/game.js'

const close = (a,b)=>assert.ok(Math.abs(a-b)<.000001,a+' versus '+b)
function serve(power = 1, aim = {x:1.6,depth:1.5}) {
  const m = newMatch(0)
  assert(hold(m,0,0))
  assert(swing(m,0,CHARGE*power,aim))
  return m
}

test('only the server can serve and power scales with the length of the hold',()=>{
  const m = newMatch(0)
  assert.equal(hold(m,1,0),false)
  assert.equal(swing(m,0,0),false)
  assert(hold(m,0,0))
  assert.equal(hold(m,0,.15),false)
  close(charge(m,0,CHARGE/2),.5)
  close(charge(m,0,20),1)
  assert(serve(1).shot.duration<serve(.5).shot.duration)
  assert(serve(.5).shot.duration<serve(.1).shot.duration)
})

test('a legal drive clears the net, bounces at the mouse target and reaches the other bat',()=>{
  for (const depth of [1,1.3,1.9,2.34]) for (const power of [0,.55,1]) {
    const m = serve(power,{x:1.34,depth})
    const {start,duration,bounce,end}=m.shot
    const net=ballAt(m,start+duration/2)
    close(net.z,0)
    assert(net.y-BALL>.412)
    const impact = ballAt(m,start+duration*bounce)
    close(impact.x,1.34)
    close(impact.y,BALL)
    close(impact.z,-depth)
    close(ballAt(m,end).z,-CONTACT)
    assert(hold(m,1,start))
    assert(swing(m,1,end,{x:-1.33,depth}))
    close(ballAt(m,m.shot.end).z,CONTACT)
  }
})

test('extreme coordinates stay bounded while missing coordinates fall back to center',()=>{
  const extreme=serve(1,{x:1e20,depth:1e20})
  assert.equal(extreme.shot.x,AIM_WIDTH)
  assert.equal(extreme.shot.depth,AIM_DEPTH)
  assert(extreme.shot.fault)
  const m=serve()
  for (let i=0;i<45;i++) {
    const p=m.turn
    assert(hold(m,p,m.shot.end-.55))
    assert(swing(m,p,m.shot.end+PERFECT/2,{x:NaN,depth:null}))
    assert(m.shot.perfect)
    assert.equal(m.shot.x,0)
    assert(m.shot.duration>.68)
  }
  assert.equal(m.rally,46)
})

test('missed and mistimed swings score exactly once, service changes, and replay resets',()=>{
  const m = newMatch(0)
  let now=0
  for (let i=0;i<GOAL;i++) {
    assert.equal(m.turn,Math.floor(i/2)%2)
    hold(m,m.turn,now)
    swing(m,m.turn,now+.2)
    if (m.turn===0) {
      hold(m,0,now+.21)
      swing(m,0,m.shot.end)
    }
    if (i<2) {
      hold(m,1,m.shot.start)
      swing(m,1,m.shot.end+(i?LATE+.002:-EARLY-.01))
      assert.equal(m.miss.reason,i?'Too late':'Too early')
      assert.equal(hold(m,1,m.shot.end),false)
    }
    now=m.shot.end+.28
    tick(m,now)
    tick(m,now)
    assert.equal(m.score[0],i+1)
    now+=1.3
    tick(m,now)
  }
  assert.equal(m.phase,'over')
  assert.equal(m.winner,0)
  assert.equal(m.best,2)
  assert.deepEqual(newMatch(now).score,[0,0])
})

test('the CPU serves, returns and can be beaten by a human',t=>{
  t.mock.method(Math,'random',()=>.2)
  const m=newMatch(0,1,1)
  for(let i=0;i<9000 && m.phase!=='over';i++){
    const now=i/50
    if(m.turn===0) {
      hold(m,0,now)
      if(m.phase==='serve' || (m.phase==='flight' && m.shot.end<=now)) swing(m,0,now,{x:m.rally%4>1?1.7:-1.7,depth:1.43})
    }
    tick(m,now)
  }
  assert.equal(m.winner,0)
  assert.equal(m.score[0],GOAL)
})

test('two clients see opposite sides and can return at contact with network transit',()=>{
  const m=serve()
  const aims=[{x:1,depth:1.5},{x:-1,depth:2}]
  const [a,b]=[0,1].map(p=>projectMatch(m,p,aims,1.2,false,null,1.2))
  assert.equal(a.ball.x,-b.ball.x)
  assert.equal(a.ball.z,-b.ball.z)
  assert.equal(a.target,null)
  assert.equal(b.target.x,1)
  assert.equal(b.target.z,-2)
  hold(m,1,1.2)
  tick(m,m.shot.end+.15,.16)
  swing(m,1,m.shot.end+.15,aims[1],.16)
  assert(m.shot.perfect)
})

test('an early release inside the window keeps the ball in flight until the paddle reaches it',()=>{
  const m=serve()
  const now=m.shot.end-.12
  const expected=ballAt(m,now)
  hold(m,1,now-.2)
  swing(m,1,now)
  assert.deepEqual(ballAt(m,now),expected)
  close(ballAt(m,m.shot.start).z,-CONTACT)
})

test('latency compensation does not penalize a release at the start of the cue',()=>{
  const m=serve()
  hold(m,1,m.shot.start)
  swing(m,1,m.shot.end-.16,{x:0,depth:2},.11)
  assert.equal(m.miss,null)
  assert.equal(m.rally,2)
})

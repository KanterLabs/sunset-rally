import test from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, hold, swing, tick, sampleBall } from '../shared/match.js'
import { CHARGE, HOT, landing, latest, size, windowScale, sudden, currentShots, BOSSES, rules } from '../shared/arcade.js'
import { projectMatch, createFlick } from '../src/game.js'
import { quests,track,recordDuel } from '../src/profile.js'

const fresh=options=>newMatch(0,null,0,options)
function hit(m,{power=.7,error=0,aim={}}={}) {
  const t=m.shot?m.shot.end+error:m.started+power*CHARGE
  assert.ok(hold(m,m.turn,t-power*CHARGE))
  assert.ok(swing(m,m.turn,t,aim))
  return latest(m)
}

test('flick adds a signed arc and a kick after bouncing at the intended location',()=>{
  const input=createFlick()
  input.push(.6,4)
  input.push(.31,4.1)
  const spin=input.release(4.12)
  assert.equal(spin,-1)
  input.push(.65,6)
  input.push(.71,6.09)
  assert.equal(input.release(6.35),0)
  const s=hit(fresh(),{aim:{x:0,depth:1.27,spin}})
  assert(sampleBall(s,s.start+s.duration*.36).x>.5)
  assert(Math.abs(sampleBall(s,s.start+s.duration*s.bounce).x)<.001)
  assert(s.endX<-.27)
})
test('overcharging moves the visible reticle and authoritative landing point together',()=>{
  const m=fresh()
  const aim={x:.5,depth:1.6}, t=HOT+.37
  assert.deepEqual(landing(aim,CHARGE),aim)
  hold(m,0,0)
  const view=projectMatch(m,0,[aim,aim],t,false,0,t)
  assert(view.overcharge)
  swing(m,0,t,aim)
  assert.notEqual(m.shot.x,aim.x)
  assert.equal(m.shot.x,view.target.x)
  assert.equal(m.shot.depth,-view.target.z)
})
test('a string of perfect returns speeds up and triggers a special every third hit',()=>{
  const m=fresh()
  const a=hit(m)
  const b=hit(m)
  const c=hit(m)
  assert(a.duration>b.duration && b.duration>c.duration)
  assert.deepEqual(m.combo,[1,1])
  hit(m);hit(m)
  assert.deepEqual(m.combo,[2,2])
  const smash=hit(m)
  assert(smash.super && smash.perfect)
  assert.deepEqual(m.combo,[2,0])
  hit(m,{error:.09})
  assert.deepEqual(m.combo,[0,0])
  assert.equal(m.stats[1].supers,1)
})
test('in Chaos all three shots can be returned, in turn, with one score after a miss',()=>{
  const m=fresh({rule:3})
  hit(m); hit(m)
  const shots=currentShots(m)
  assert.equal(new Set(shots.map(s=>s.x)).size,3)
  assert.equal(shots[0].receiver,0)
  for(let wave=0;wave<5;wave++) {
    for(let i=0;i<3;i++) {
      assert.equal(m.turn,wave%2)
      const s=m.shot
      hit(m,{power:.3,error:-.04})
      const flight=currentShots(m)
      assert.equal(flight.length,3)
      assert.equal(flight.some(next=>s.id===next.id),false)
      assert(flight[1].end-flight[0].end>=.469)
      assert(flight[2].end-flight[1].end>=.469)
      assert(JSON.stringify(m).length<5600)
    }
  }
  assert(size(m)<.5)
  assert(windowScale(m)<.8)
  const ending=m.shot.end+.3
  tick(m,ending)
  assert.deepEqual(m.score,[1,0])
  tick(m,ending+2)
  assert.equal(currentShots(m).length,0)
  assert.deepEqual(m.combo,[0,0])
  assert.equal(size(m),1)
})

test('rule selection isolates the variants and ties trigger sudden death',()=>{
  assert.deepEqual(rules({rule:45,arena:'bad'}),{arena:0,rule:0})
  for (let rule=0;rule<4;rule++) {
    const m=fresh({rule})
    m.score=[4,4]
    assert(sudden(m))
    hit(m); hit(m)
    assert.equal(m.extra.length,rule%2*2)
    assert.equal(size(m)<1,rule>=2)
    tick(m,m.shot.end+1)
    assert.equal(m.phase,'over')
  }
})

test('all five CPU rivals have a home court and a distinctive opening strategy',t=>{
  t.mock.method(Math,'random',()=>.61)
  const styles=new Set()
  for(let i=0;i<BOSSES.length;i++){
    const m=newMatch(0,1,0,{boss:i,rule:3})
    assert.equal(m.rule,0)
    assert.equal(m.arena,i+1)
    hit(m,{power:.3})
    const release=m.ai.release
    tick(m,release)
    assert.equal(m.rally,2)
    styles.add([m.shot.depth,m.shot.power,m.shot.spin].join('/'))
    if (i===3) assert(m.shot.float && Math.abs(m.shot.spin)===1)
  }
  assert.equal(styles.size,5)
})

function profile(){
  return {games:0,wins:0,comeback:0,best:0,fastest:0,perfect:0,beat:[],rivalries:{},unlocked:0}
}
test('progress is idempotent, daily goals rotate, and earned gear survives the reset',()=>{
  const p=profile(), m=newMatch(0,1,0,{boss:1})
  const log=track(p,0,null)
  const when=Date.UTC(2026,11,17)
  for(let i=0;i<42;i++){
    hit(m,{power:.6,aim:{spin:.8,x:1.42,depth:2}})
    log.update(m,when)
    log.update(m,when)
  }
  assert.equal(p.perfect,20)
  assert.equal(p.best,42)
  assert(p.fastest>15)
  m.phase='over'
  m.winner=0
  m.stats[0].deficit=3
  log.update(m,when)
  log.update(m,when)
  assert.equal(p.games,1)
  assert.equal(p.comeback,3)
  assert.deepEqual(p.beat,[1])
  assert.equal(quests(p,when).filter(q=>q.done).length>=2,true)
  assert(quests(p,when+86400000).every(q=>!q.done && q.count===0))
  assert.equal(p.unlocked,7)
})

test('head-to-head wins, losses and streaks are separate per rivalry',()=>{
  const p=profile()
  for (const result of [true,true,false,false,false]) recordDuel(p,'first',result)
  recordDuel(p,'second',true)
  const restored=JSON.parse(JSON.stringify(p))
  assert.deepEqual(restored.rivalries.first,{wins:2,losses:3,streak:-3})
  assert.deepEqual(recordDuel(restored,'first',true),{wins:3,losses:3,streak:1})
  assert.equal(restored.rivalries.second.streak,1)
})

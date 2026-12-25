import test from 'node:test'
import assert from 'node:assert/strict'
import {match,step,DT} from '../shared/hockey.js'
import {packTable,unpackTable} from '../shared/hockey-wire.js'
import {prediction} from '../src/hockey/prediction.js'

// One straight pass with a slowing puck and a constant-speed rival. Vary
// delivery time independently of the display clock, retaining socket order.
function replay(fps,rate) {
  const g=match(),packets=[]
  g.phase='live'
  Object.assign(g.puck,{x:-3,y:-2,vx:5,vy:3})
  const jitter=[9,-8,13,-3,0,16,-10,4]
  for(let tick=0,next=0;tick<=252;tick++) {
    const t=tick*DT
    if(tick===next) {
      const hz=rate(t)
      g.players[1].x=g.players[1].tx=5*t-3
      const due=t+.028+jitter[packets.length%jitter.length]/1000
      const at=Math.max(packets.at(-1)?.at??0,due)
      packets.push({at,bytes:packTable(g,1,t,1,hz,true)})
      next+=180/hz
    }
    step(g)
  }
  let now,game,last
  const engine=prediction(),remote={now:()=>now,send:()=>true}
  const errors={puck:[],rival:[]}
  for(let i=0;i<=fps*1.35;i++) {
    now=i/fps
    while(packets.length&&packets[0].at<=now) {
      const p=packets.shift()
      game=unpackTable(p.bytes,0,now,game,p.at)
      engine.update(game,p.at)
    }
    if(!game)continue
    const view=engine.frame(game,{x:0,y:5.88,held:false},remote,1/fps)
    if(now>.3) {
      const rival=view.players[1].x
      assert(rival>=last.players[1].x,'a timing correction reversed the rival')
      assert(rival>=5*(now-.16)-3,'rival is more than 160 ms behind')
      errors.puck.push((view.puck.x-last.puck.x)*fps/view.puck.vx-1)
      errors.rival.push((rival-last.players[1].x)*fps/5-1)
    }
    last=view
  }
  const rms=a=>Math.sqrt(a.reduce((sum,n)=>sum+n*n,0)/a.length)
  return {puck:rms(errors.puck),rival:rms(errors.rival)}
}

for(const fps of [60,120,144]) {
  test('puck and rival move steadily through jitter at '+fps+' FPS',()=>{
    for(const hz of [15,30,60]) {
      const e=replay(fps,()=>hz)
      assert(e.puck<.02&&e.rival<.045,JSON.stringify({hz,...e}))
    }
    const e=replay(fps,t=>t<.52?60:t<.94?15:30)
    assert(e.puck<.02&&e.rival<.18,JSON.stringify(e))
  })
}

test('a gap holds the far mallet at its last sample and a goal clears the interpolation history',()=>{
  const g={...match(),now:1,phase:'live',rate:15,round:1,ack:[0,0]}
  const engine=prediction(),cmd={x:0,y:5.88,held:false}
  let now=1.03
  const remote={now:()=>now,send:()=>true}
  g.players[1].tx=3
  engine.update(g,now)
  for(let i=0;i<25;i++) {
    now+=1/60
    const v=engine.frame(g,cmd,remote,1/60)
    assert.equal(v.players[1].x,0)
  }
  g.phase='goal'
  engine.update(g,now)
  assert.equal(engine.frame(g,cmd,remote,1/60),g)
  g.phase='ready'
  g.players[1].x=-2
  g.now=now
  engine.update(g,now)
  assert.equal(engine.frame(g,cmd,remote,1/60).players[1].x,-2)
})

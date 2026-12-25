import test from 'node:test'
import assert from 'node:assert/strict'
import { latencyMeter,matchClock,inputTime } from '../shared/network.js'
import { encodeTable,decodeState,encodeAction,decodeAction,encodePress } from '../shared/wire.js'
import { DT,match,move,step,copyTable,H,PUCK,W } from '../shared/hockey.js'
import { newMatch } from '../shared/match.js'
import { previewStroke } from '../src/stroke.js'
import { perspective,predict,prediction } from '../src/hockey/prediction.js'
import { applyInput } from '../server/hockey.js'
import { renderScale } from '../src/world/resolution.js'

test('binary commands retain timing and precision, reject wrong game or length',()=>{
  const fields={seq:56789,at:300.1234}
  for(const action of [
    {type:'input',round:9,x:-3.125,y:6,held:true},
    {type:'hold',aim:undefined},
    {type:'release',aim:{x:-.25,depth:1.75,spin:.5}}
  ]) {
    const expected={...action,...fields}
    const wire=encodeAction(action.type,expected,fields.at)
    const hockey=action.type==='input'
    assert(wire.byteLength<=25)
    assert.deepEqual(decodeAction(Buffer.from(wire),hockey),expected)
    assert.equal(decodeAction(wire,!hockey),null)
    assert.equal(decodeAction(wire.slice(1),hockey),null)
  }
  assert.deepEqual(decodeState(encodePress(1,4,9)),{type:'press',seq:4,time:9,player:1})
})

test('table decodes the guest targets, motion, scores and latest goal in local coordinates',()=>{
  const m=match()
  m.phase='live'
  m.last=1
  m.banks=2
  move(m,1,{x:1.25,y:-4,held:true})
  Object.assign(m.puck,{y:H+PUCK,vx:0,vy:9})
  step(m)
  const wire=encodeTable(m,7,12.25,[31,12])
  assert.equal(wire.byteLength,148)
  const host=decodeState(wire),guest=perspective(host,1)
  assert.deepEqual(guest.score,[1,0])
  assert.deepEqual(guest.ack,[12,31])
  assert.equal(guest.last,0)
  assert.equal(guest.players[0].tx,-1.25)
  assert.equal(guest.players[0].ty,4)
  assert.equal(guest.players[0].held,true)
  assert.equal(guest.event.side,0)
  assert(guest.event.bank&&!guest.event.own)
  assert.deepEqual(perspective(guest,1),host)
})

test('latency filter rejects spikes, bounds timestamp claims and restarts on a new clock base',()=>{
  const meter=latencyMeter()
  for(const dt of [.08,.082,.079,.56,.081])meter.sample(dt)
  assert(Math.abs(meter.rtt-.08)<.005)
  assert(inputTime(10,-1,meter)>9.93)
  assert(inputTime(10,42,meter)<10)
  assert.equal(inputTime(10,NaN,meter),10-meter.transit)
  let t=20
  const client=matchClock(()=>t)
  client.echo({at:19.92,now:4.96})
  t++
  client.echo({at:20.5,now:5.3})
  assert(Math.abs(client.now()-6)<.0001)
  client.pause(6)
  t+=20
  client.echo({at:t-.08,now:6,frozen:true})
  assert.equal(client.now(),6)
  client.resume(6)
  t+=.5
  assert(Math.abs(client.now()-6.54)<.001)
})

// The server clock is 15 s behind the browser. Each leg has its own delay.
// Returns the client's error against true server time in seconds.
function echoLink() {
  let t=20
  const client=matchClock(()=>t)
  return (up,down)=>{
    const at=++t
    t+=up+down
    client.echo({at,now:at+up-15})
    return client.now()-(t-15)
  }
}
const within=(error,limit,label)=>assert(Math.abs(error)<=limit+.0005,
  `${label}: clock error ${Math.round(error*1000)} ms, limit ${Math.round(limit*1000)} ms`)

test('a clean echo repairs a clock set by one or two stalled echoes',()=>{
  for(const [label,up,down] of [['downlink',.04,.52],['uplink',.52,.04]])for(const stalls of [1,2]) {
    const echo=echoLink()
    for(let i=0;i<stalls;i++)within(echo(up,down),.24,label+' stall')
    within(echo(.04,.04),.052,`${label} after ${stalls}`)
    if(stalls===1)within(echo(up,down),.052,label+' stall rejected later')
  }
})

test('a faster but lopsided echo cannot step a correct clock',()=>{
  const fresh=echoLink()
  within(fresh(.2,.2),0,'even route')
  within(fresh(.04,.32),.004,'faster uneven echo')
  const long=echoLink()
  for(let i=0;i<2;i++)within(long(.15,.15),0,'long route')
  for(const down of [.25,.35])within(long(.15,down),0,'growing queue')
})

test('a backward clock correction does not mute hockey movement',()=>{
  const game={...match(),round:1,rate:60,now:1,phase:'live',ack:[0,0]}
  const engine=prediction(),sent=[]
  let at=1.3
  const remote={now:()=>at,send:(_,action)=>{sent.push(action.x);return true}}
  const input=x=>engine.input(game,{x,y:5,held:false},remote)
  input(0)
  at=1.1;input(1)
  at=1.105;input(2)
  at=1.12;input(3)
  assert.deepEqual(sent,[0,1,3])
})

test('a corrected clock lets the mallet replay new moves behind an unacknowledged press',()=>{
  const game={...match(),round:1,rate:60,now:10,phase:'live',ack:[0,0]}
  const engine=prediction(),sent=[]
  let at=10.234,view
  const remote={now:()=>at,send:(_,action)=>{sent.push([action.seq,action.held]);return true}}
  engine.update(game,at)
  engine.frame(game,{x:0,y:5.88,held:true},remote,1/60)
  at=10.05
  for(let i=0;i<6;i++) {
    at+=1/60
    view=engine.frame(game,{x:3,y:5,held:false},remote,1/60)
  }
  assert.deepEqual(sent,[[1,true],[2,false]])
  assert.equal(view.players[0].held,false)
  assert(view.players[0].x>2,`mallet at ${view.players[0].x}, target 3`)
})

test('a correction preserves a queued charge release before the next press',()=>{
  const game={...match(),round:1,rate:60,now:10,phase:'live',ack:[0,0]}
  Object.assign(game.players[0],{held:true,charge:.3})
  const engine=prediction()
  let at=10.22
  const remote={now:()=>at,send:()=>true}
  engine.update(game,at)
  engine.input(game,{x:0,y:5,held:true},remote)
  at+=.02
  engine.input(game,{x:1,y:5,held:true},remote)
  at+=.02
  engine.input(game,{x:2,y:5,held:false},remote)
  at=10.05
  const view=engine.frame(game,{x:3,y:5,held:true},remote,1/60)
  assert.equal(view.players[0].held,true)
  assert(view.players[0].armed>0,'the previous release must still arm the shot')
  assert.equal(game.players[0].armed,0)
})

test('a repair leaves room for the table tick even when the latest delay is all one way',()=>{
  const echo=echoLink()
  within(echo(.52,.04),.24,'first delayed probe')
  // True time is at the far end of this probe. Snapping to its midpoint
  // would put the clock 40 ms behind, after it started 240 ms ahead.
  const error=echo(0,.08)
  assert(error>=.006&&error<=.0125,'correct only as far as the tick allowance')
})

test('delayed hockey control replays free steps, queued input is acknowledged only after application',()=>{
  const g=match()
  g.phase='live'
  const r={tick:1,game:g,history:[],inputs:[],ack:[0,0]}
  for(let i=0;i<12;i++) {
    r.history.push({before:copyTable(g),inputs:[]})
    step(g)
  }
  applyInput(r,0,{x:3,y:5,seq:1},.94)
  assert(r.game.players[0].x>1)
  assert.deepEqual(r.ack,[1,0])
  applyInput(r,0,{x:1,y:6,seq:2},1)
  assert.deepEqual(r.ack,[1,0])
  assert.equal(r.inputs[0].cmd.seq,2)
  const m=match()
  m.phase='live'
  m.quiet=1
  Object.assign(m.puck,{x:W-PUCK,vx:9})
  assert.equal(step(m),true)
  assert.equal(m.seq,0)
})

test('prediction responds immediately, including a return, without awarding points or changing records',()=>{
  const cmd={x:0,y:2,held:true}
  const game={...match(),now:1,phase:'live',ack:[0,0]}
  Object.assign(game.puck,{x:0,y:4.61,vy:5})
  const original=structuredClone(game)
  const view=predict(game,[],cmd,1)
  assert(view.players[0].y<game.players[0].y)
  assert(view.puck.vy<0)
  assert.deepEqual(game,original)
  Object.assign(game.puck,{y:-8.35,vy:-14})
  const out=predict(game,[],cmd,22)
  assert.deepEqual(out.score,[0,0])
  assert.equal(out.phase,'live')
  const m=newMatch(0)
  const shot=previewStroke(m,0,.1,.35,{x:0,depth:1.75})
  assert.equal(shot.phase,'flight')
  assert.equal(m.stats[0].hits,0)
  assert.equal(m.phase,'serve')
})

test('recovered input starts above the server watermark and acknowledged movement stops replaying',()=>{
  const game={...match(),round:2,now:1,ack:[84,3]}
  const engine=prediction()
  let sent
  const remote={now:()=>1.04,send:(_,data)=>{sent=data;return true}}
  engine.update(game,1.04)
  engine.frame(game,{x:2,y:5,held:true},remote,.016)
  assert.equal(sent.seq,85)
  game.ack[0]=85
  engine.update(game,1.04)
  assert.equal(engine.frame(game,{x:0,y:6,held:false},remote,.1).players[0].charge,0)
})

test('graphics budget responds before frame times fall to 30 FPS',()=>{
  const sample=renderScale()
  for(let i=0;i<10;i++)sample(.023)
  assert(sample(0)<1)
})

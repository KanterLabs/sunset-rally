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

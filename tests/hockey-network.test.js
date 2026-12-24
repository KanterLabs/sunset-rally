import test from 'node:test'
import assert from 'node:assert/strict'
import {match,step,move,DT,PUCK,H} from '../shared/hockey.js'
import {packMove,unpackMove,packTable,unpackTable,RATES} from '../shared/hockey-wire.js'
import {delivery} from '../server/hockey-rate.js'
import {perspective,predict,prediction} from '../src/hockey/prediction.js'

const close=(x,y,margin=.0021)=>assert(Math.abs(x-y)<=margin,`${x} differs from ${y}`)
test('compact movement is 11 bytes, subpixel accurate across clock wraps, and rejects truncated input',()=>{
  for(const at of [0,65.5359,300.1234,4340000]){
    const cmd={seq:170002,round:801,held:true,x:-4.245,y:7.245,age:.085}
    const data=packMove(cmd,at),msg=unpackMove(Buffer.from(data),at+.19)
    assert.equal(data.byteLength,11)
    for(const k of ['held','seq','round'])assert.equal(msg[k],cmd[k])
    close(msg.x,cmd.x);close(msg.y,cmd.y);close(msg.at,at,.00051);close(msg.age,.085,.0041)
    assert.equal(unpackMove(data.slice(1),at),null)
    assert.equal(unpackMove(new Uint8Array(11),at),null)
    const probe=packMove(cmd,at,13.11)
    assert.equal(probe.byteLength,15)
    assert.equal(unpackMove(probe,at).probe,13110)
    assert.equal(unpackMove(probe.slice(0,11),at),null)
  }
})
test('absolute compact tables survive skipped motion, mirror ACKs and preserve max power timers and event flags',()=>{
  const g=match()
  g.phase='live'
  g.last=1
  g.banks=1
  Object.assign(g.puck,{y:H+PUCK,vy:8.1})
  step(g)
  assert.equal(g.event.kind,'goal')
  const at=4294967.301
  const wire=packTable(g,89,at,158555,15,true,{stamp:6,received:at-.035,peer:.082})
  const full=unpackTable(Buffer.from(wire),1,at-.5,null,4294967.4)
  const guest=perspective(full,1)
  assert.equal(guest.ack[0],158555)
  assert.deepEqual(guest.score,[1,0])
  assert(guest.event.bank&&!guest.event.own&&guest.event.side===0)
  close(full.echo.at,4294967.337,.0001)
  close(full.echo.now,at,.0001);close(full.echo.peer,.082,.0001)
  g.players[1].charge=.999
  g.players[1].armed=.36
  g.players[0].cool=2.6
  move(g,0,{held:true,x:1.775,y:3.14})
  const later=packTable(g,89,at+.4,158558,30,false)
  const after=unpackTable(later,1,at,full)
  assert.equal(after.rate,30)
  assert.deepEqual(after.event,full.event)
  assert.equal(after.echo,undefined)
  assert(after.players[0].held)
  close(after.players[1].armed,.36,.003)
  close(after.players[0].cool,2.6)
  close(after.players[0].ty,3.14)
  close(after.players[1].charge,1)
  assert.throws(()=>unpackTable(later,1,at,{round:88}))
  assert.throws(()=>unpackTable(later.slice(0,-1),1,at,full))
})
test('compact codec stays small through live play and reasserts scores, records and complete motion',()=>{
  const g=match(),at=90000
  let previous,total=0,n=0
  for(let i=0;i<5400&&g.phase!=='over';i++) {
    for(let j=0;j<2;j++)move(g,j,{x:Math.sin(i*.021+j)*4,y:(j?-1:1)*4.9,held:i%320<95})
    step(g,()=>.4)
    if(i%12!==0&&g.seq===previous.seq&&g.phase===previous.phase)continue
    const detail=i%180===0||g.seq!==previous.seq||g.phase!==previous.phase
    const wire=packTable(g,123,at+i*DT,i,15,detail)
    total+=wire.byteLength;n++
    const current=unpackTable(wire,0,at,previous)
    assert.equal(current.ack[0],i)
    for(const k of ['phase','seq','best','rally','last'])assert.equal(current[k],g[k])
    assert.deepEqual(current.score,g.score)
    assert.equal(current.event?.kind,g.event?.kind)
    for(const k of ['x','y','vx','vy'])close(current.puck[k],g.puck[k])
    for(const j of [0,1])for(const k of ['x','y','tx','ty'])close(current.players[j][k],g.players[j][k])
    previous=current
  }
  assert(n>100&&total/n<40)
})
test('each connection adapts independently across all tiers with slow promotion and immediate backoff',()=>{
  const a=delivery(0),b=delivery(0)
  const fast={rtt:.059,jitter:.003}
  const rates=new Set([a.rate])
  for(let i=1;i<=14;i++){
    a.update(i*.5,fast,false)
    rates.add(a.rate)
    b.update(i*.5,{rtt:.18,jitter:.03},false)
  }
  assert.equal(a.rate,60)
  assert.equal(b.rate,15)
  for(let i=0;i<4;i++)b.observe(7.1,{at:6.95,age:.2})
  b.update(7.5,fast,false)
  a.update(7.5,fast,true)
  rates.add(b.rate)
  assert.deepEqual([...rates].sort((x,y)=>x-y),RATES)
  for(let i=16;i<22;i++)a.update(i*.5,fast,false)
  assert.equal(a.rate,10)
  a.update(11,fast,false)
  assert.equal(a.rate,15)
  a.sent(11,true,false,true)
  assert(!a.due(11.03)&&a.due(11.067)&&a.refresh(12))
})
test('a distant route can sustain 15 Hz and recover even when samples span more than 300 ms',()=>{
  const stream=delivery(0),route={rtt:.275,jitter:.014}
  function sample(now,queued=false) {
    // A movement can arrive almost a full table interval after the last
    // snapshot, on top of the actual round trip.
    const age=.14+1/stream.rate-.005
    for(let j=0;j<5;j++)stream.observe(now,{at:now-.135,age})
    stream.update(now,route,queued)
  }
  for(let i=1;i<=8;i++)sample(i*.5)
  assert.equal(stream.rate,15)
  sample(4.5,true)
  assert.equal(stream.rate,10)
  for(let i=10;i<=16;i++)sample(i*.5)
  assert.equal(stream.rate,15)
})
test('growing delay on an initially clear connection slows delivery before the socket backs up',()=>{
  const stream=delivery(0)
  stream.update(.5,{rtt:.16,jitter:.01},false)
  stream.update(1,{rtt:.24,jitter:.01},false)
  assert.equal(stream.rate,10)
  for(let i=3;i<=12;i++)stream.update(i*.5,{rtt:.17,jitter:.045},false)
  assert.equal(stream.rate,10)
  for(let i=13;i<=16;i++)stream.update(i*.5,{rtt:.17,jitter:.01},false)
  assert.equal(stream.rate,15)
})
test('10 Hz client renders movement between sends, drops queued motion and prioritizes charge edges',()=>{
  const g={...match(),round:2,rate:10,now:1,ack:[10,0],phase:'live'}
  const p=prediction(),sent=[]
  let now=1
  const remote={now:()=>now,send:(_,action)=>{sent.push(action);return true}}
  p.update(g,now)
  const frame=(t,x,held=false)=>{
    now=1+t
    return p.frame(g,{x,y:5.88,held},remote,1/60)
  }
  frame(0,0)
  const a=frame(.016,3),b=frame(.033,3)
  assert(b.players[0].x>a.players[0].x)
  assert.equal(sent.length,1)
  remote.queued=true
  frame(.1,3)
  frame(.11,3,true)
  frame(.12,2,false)
  frame(.25,1)
  remote.queued=false
  frame(.26,-1)
  assert.deepEqual(sent.map(c=>[c.seq,c.x,c.held]),[[11,0,false],[12,3,true],[13,2,false],[14,-1,false]])
  Object.assign(g.puck,{vx:4,vy:6})
  const at=t=>predict(g,[],{x:1,y:3},1+t).puck
  assert(at(.18).x>at(.14).x)
  assert.deepEqual(at(.20),at(.8))
  const stalled=frame(.42,4)
  assert(frame(.44,4).players[0].x>stalled.players[0].x)
})

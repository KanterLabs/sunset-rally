import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {installRooms} from '../server/rooms.js'
import {installHockey} from '../server/hockey.js'
import {installEights} from '../server/eights.js'
import {choose} from '../shared/eights.js'
import {decodeState,encodeAction} from '../shared/wire.js'
import {packMove,unpackTable} from '../shared/hockey-wire.js'

async function arena(t,path) {
  const server=createServer()
  installRooms(server)
  installHockey(server)
  installEights(server)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host='127.0.0.1:'+server.address().port
  const clients=[]
  t.after(()=>{
    for(const c of clients)c.terminate()
    server.close()
  })
  return async (origin='http://'+host)=>{
    const ws=new WebSocket('ws://'+host+path,{origin})
    clients.push(ws)
    const frames=[]
    let side,table
    ws.on('message',(wire,binary)=>{
      if(!binary) {
        const data=JSON.parse(wire)
        if(data.hockey===3)side=data.side
        frames.push(data)
      } else if(side==null)frames.push(decodeState(wire))
      else {
        const now=performance.now()/1000
        table=unpackTable(wire,side,now,table,now)
        frames.push(table)
      }
    })
    await once(ws,'open')
    return {
      ws,frames,
      send:data=>ws.send(data instanceof ArrayBuffer?data:JSON.stringify(data)),
      async read(type,predicate=()=>true) {
        const deadline=Date.now()+5500
        while(Date.now()<deadline) {
          const i=frames.findIndex(d=>d.type===type&&predicate(d))
          if(i!==-1)return frames.splice(i,1)[0]
          await new Promise(resolve=>setTimeout(resolve,8))
        }
        assert.fail('Timeout awaiting '+type)
      }
    }
  }
}

test('compact hockey and v2 share a table, including rejoin, timed presses and releases',async t=>{
  const connect=await arena(t,'/hockey')
  const a=await connect(),b=await connect()
  a.send({type:'create',version:2})
  const {code}=await a.read('created')
  b.send({type:'join',version:2,hockey:3,code})
  const {token,hockey}=await b.read('session')
  assert.equal(hockey,3)
  const initial=await b.read('state')
  assert.equal(initial.rate,15)
  const cmd={x:2,y:5,age:.05,held:true,seq:1,round:1}
  b.send(packMove(cmd,initial.now,performance.now()/1000))
  const pressed=await b.read('state',s=>s.echo)
  assert(pressed.players[1].held)
  const mirror=await a.read('state',s=>s.ack[1]===1)
  assert.equal(mirror.players[1].tx,-2)
  b.send(packMove({...cmd,seq:2,held:false},pressed.now))
  assert(!(await b.read('state',s=>s.ack[1]===2)).players[1].held)
  b.ws.terminate()
  await a.read('recovery')
  const c=await connect()
  c.send({type:'resume',code,token})
  assert.equal((await c.read('session')).hockey,3)
  assert.equal((await c.read('state')).ack[1],2)
  c.send({type:'leave'})
  await a.read('left')
})

for(const path of ['/hockey','/play']) {
  test(path+' rejects foreign origins and accepts a legacy JSON peer',async t=>{
    const connect=await arena(t,path)
    await assert.rejects(connect('http://example.invalid'))
    const a=await connect(),b=await connect()
    a.send({type:'create'})
    const {code}=await a.read('created')
    b.send({type:'join',code,version:2})
    const state=await a.read('state')
    if(path==='/play'){
      a.send({type:'hold',seq:state.game.seq})
      assert.notEqual((await a.read('state')).game.press[0],null)
    } else {
      a.send({type:'input',round:1,x:2,y:4})
      await a.read('state',d=>d.players[0].tx===2)
    }
    a.ws.terminate()
    await b.read('left')
  })

  test(path+' retains a private seat, freezes time and resumes both on the same tick',async t=>{
    const connect=await arena(t,path)
    const a=await connect(),b=await connect()
    a.send({type:'create',version:2})
    const {code}=await a.read('created')
    b.send({type:'join',code,version:2})
    const {token}=await b.read('session')
    const state=await a.read('state')
    const hockey=path==='/hockey'
    if(hockey) {
      b.send(encodeAction('input',{seq:17,round:1,x:3,y:5,held:true},state.now))
      await a.read('state',d=>d.ack[1]===17&&d.players[1].tx===-3)
    } else {
      a.send(encodeAction('hold',{seq:0},state.now))
      await b.read('press')
    }
    b.ws.terminate()
    const stopped=await a.read('recovery')
    assert.equal(stopped.countdown,null)
    const c=await connect()
    c.send({type:'resume',code,token:'invalid'})
    await c.read('expired')
    c.send({type:'join',code,version:2})
    await c.read('unavailable')
    c.send({type:'resume',code,token})
    const countdown=await c.read('recovery')
    assert.equal(countdown.countdown,3)
    assert.equal(countdown.now,stopped.now)
    const paused=await c.read('state')
    if(hockey)assert(!paused.players[1].held)
    else assert.deepEqual(paused.game.press,[null,null])
    // A second transport can arrive before the old socket's close event.
    const replacement=await connect()
    replacement.send({type:'resume',code,token})
    await replacement.read('session')
    await replacement.read('state')
    const start=performance.now()
    a.send({type:'probe',at:1})
    assert.equal((await a.read('echo')).now,stopped.now)
    a.send(encodeAction(hockey?'input':'hold',{seq:hockey?1:0,round:1,x:2,y:3},stopped.now))
    const [one,two]=await Promise.all([a,replacement].map(peer=>peer.read('resumed')))
    assert(performance.now()-start>2700)
    assert.equal(one.now,two.now)
    assert(Math.abs(one.now-stopped.now)<.001)
    const fresh=await replacement.read('state')
    if(hockey) {
      assert.deepEqual(fresh.ack,[0,17])
      replacement.send(encodeAction('input',{seq:18,round:1,x:-1,y:4},one.now))
      await a.read('state',d=>d.ack[1]===18&&d.players[1].tx===1)
    } else {
      assert.deepEqual(fresh.game.press,[null,null])
      a.send(encodeAction('hold',{seq:0},one.now))
      a.send(encodeAction('release',{seq:0,aim:{x:1,depth:1.8,spin:0}},one.now))
      await replacement.read('state',d=>d.game.phase==='flight')
    }
    replacement.send({type:'leave'})
    await a.read('left')
  })
}

test('Crazy Eights keeps server hands private and rejects replayed turns and unowned cards',async t=>{
  const connect=await arena(t,'/eights')
  await assert.rejects(connect('http://example.invalid'))
  const a=await connect(),b=await connect()
  a.send({type:'create',version:2})
  const {code}=await a.read('created')
  b.send({type:'join',code,version:2})
  await a.read('created',d=>d.seats.length===2)
  a.send({type:'deal'})
  const hands=await Promise.all([a,b].map(p=>p.read('state')))
  for(const [i,state] of hands.entries()) {
    assert.equal(state.side,i)
    assert.equal(state.hand.length,7)
    assert.deepEqual(Object.keys(state).sort(),['active','bots','counts','drawCount','event','hand','now','round',
      'seq','side','top','turn','type','votes','winner'])
    assert.deepEqual(state.counts,[7,7])
    assert.equal(state.top,hands[1-i].top)
  }
  assert.equal(new Set(hands.flatMap(s=>s.hand)).size,14)
  b.send({type:'draw',round:1,seq:0})
  a.send({type:'play',round:1,seq:0,card:hands[1].hand[0]})
  const move=choose(hands[0])
  a.send(move)
  a.send(move)
  const [first,other]=await Promise.all([a,b].map(p=>p.read('state')))
  assert.equal(first.seq,1)
  assert.equal(first.event.side,0)
  assert.equal(first.event.type,move.type)
  assert.equal(other.counts[0],first.hand.length)
  assert.equal(first.counts[1],other.hand.length)
  assert.deepEqual(other.event,first.event)
  assert.equal(other.event.card,move.card)
  a.send({type:'probe',at:1})
  await a.read('echo')
  assert(!a.frames.some(f=>f.type==='state'))
  b.send({type:'leave'})
  await a.read('left')
})

test('eight seats require the host to deal, reject a ninth, continue when the first player leaves',async t=>{
  const connect=await arena(t,'/eights')
  const players=await Promise.all(Array.from({length:9},()=>connect()))
  const [host,guest]=players
  host.send({type:'create',version:2})
  const {code}=await host.read('created')
  for(const [i,p] of players.slice(1,8).entries()) {
    p.send({type:'join',version:2,code})
    await host.read('created',frame=>frame.seats.length===i+2)
  }
  guest.send({type:'deal'})
  guest.send({type:'probe',at:5})
  await guest.read('echo')
  assert(!guest.frames.some(f=>f.type==='state'))
  players[8].send({type:'join',version:2,code})
  await players[8].read('unavailable')
  host.send({type:'deal'})
  const states=await Promise.all(players.slice(0,8).map(p=>p.read('state')))
  assert.equal(new Set(states.flatMap(s=>s.hand)).size,40)
  assert.deepEqual(states[0].counts,Array(8).fill(5))
  assert.equal(states[0].drawCount,11)
  assert(states.every((s,i)=>s.side===i&&s.top===states[0].top&&s.hand.length===5))
  host.send({type:'leave'})
  const bot=await guest.read('state',s=>s.bots[0])
  assert.deepEqual(bot.hand,states[1].hand)
  const after=await guest.read('state',s=>s.seq===1)
  assert.equal(after.event.side,0)
  assert.equal(after.bots[0],true)
  players[8].send({type:'join',version:2,code})
  await players[8].read('unavailable')
})

for(const [path,ms] of [['/hockey',4],['/play',10],['/eights',100]]) {
  test(path+' runs one room timer, only while a room exists',async t=>{
    const live=new Map(),start=globalThis.setInterval,stop=globalThis.clearInterval
    // Keep the 1 s heartbeat out of the way when the clock jumps below.
    t.mock.method(globalThis,'setInterval',(fn,delay)=>{
      const timer=start(delay===1000?()=>{}:fn,delay)
      if(delay!==1000)live.set(timer,delay)
      return timer
    })
    t.mock.method(globalThis,'clearInterval',timer=>{
      live.delete(timer)
      stop(timer)
    })
    const now=performance.now.bind(performance)
    let skip=0
    t.mock.method(performance,'now',()=>now()+skip)
    const running=()=>[...live.values()]
    const leave=async p=>{
      const closed=once(p.ws,'close')
      p.send({type:'leave'})
      await closed
    }
    const connect=await arena(t,path)
    const [a,b,c,d]=await Promise.all(Array.from({length:4},()=>connect()))
    assert.deepEqual(running(),[])
    a.send({type:'create',version:2})
    await a.read('created')
    b.send({type:'create',version:2})
    await b.read('created')
    assert.deepEqual(running(),[ms])
    await leave(a)
    assert.deepEqual(running(),[ms])
    await leave(b)
    assert.deepEqual(running(),[])
    // An unused room expires inside the timer callback that it stops.
    c.send({type:'create',version:2})
    await c.read('created')
    skip=901000
    await c.read('left')
    assert.deepEqual(running(),[])
    // The timer restarts and still drives play.
    d.send({type:'create',version:2})
    const {code}=await d.read('created')
    assert.deepEqual(running(),[ms])
    if(path==='/hockey') {
      const e=await connect()
      e.send({type:'join',version:2,code})
      const first=await d.read('state')
      await d.read('state',s=>s.now>first.now)
    }
    await leave(d)
    assert.deepEqual(running(),[])
  })
}

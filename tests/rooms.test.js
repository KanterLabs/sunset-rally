import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {installRooms} from '../server/rooms.js'
import {installHockey} from '../server/hockey.js'
import {decodeState,encodeAction} from '../shared/wire.js'

async function arena(t,path) {
  const server=createServer()
  installRooms(server)
  installHockey(server)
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
    ws.on('message',(wire,binary)=>frames.push(binary?decodeState(wire):JSON.parse(wire)))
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

import { randomBytes,randomInt } from 'node:crypto'
import { WebSocketServer,WebSocket } from 'ws'
import { validOrigin } from './origins.js'
import { decodeAction } from '../shared/wire.js'
import { latencyMeter,REJOIN,COUNTDOWN } from '../shared/network.js'

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
const clock=()=>performance.now()/1000
const gameTime=(r,t)=>(r.frozen??t)-r.delay
function write(ws,data,replaceable=false) {
  if(ws?.readyState!==WebSocket.OPEN)return
  if(ws.bufferedAmount>65536)return ws.terminate()
  if(replaceable&&ws.bufferedAmount>(ws.seat?.compact?0:2048))return
  ws.send(data instanceof ArrayBuffer?data:JSON.stringify(data))
  return true
}
export const send=(seat,data,replaceable)=>write(seat.ws,data,replaceable)
export const broadcast=(r,data)=>r.players.forEach(p=>send(p,data))

// A seat survives a transport interruption. Its random capability lives only
// in the socket owner's page and this process, never in the invitation URL.
export function installArena(server,hosts,game) {
  const hockey=game.path==='/hockey'
  const sockets=new WebSocketServer({noServer:true,maxPayload:hockey?512:1024,perMessageDeflate:false})
  const rooms=new Map()
  let update=null
  const limit=hockey?128:256
  const burst=hockey?90:32,rate=hockey?90:16
  function upgrade(req,socket,head) {
    if(req.url!==game.path)return
    if(sockets.clients.size>=limit||!validOrigin(req,hosts))return socket.destroy()
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws))
  }
  server.on('upgrade',upgrade)
  function end(r,leaving) {
    if(!rooms.delete(r.code))return
    if(!rooms.size) {
      clearInterval(update)
      update=null
    }
    for(const p of r.players) {
      if(!p.ws)continue
      if(p!==leaving)send(p,{type:'left'})
      p.ws.seat=null
      p.ws.close(1000)
      p.ws=null
    }
  }
  // Group card tables admit players until the host deals. A guest leaving
  // the lobby frees a seat. During play a bot can keep a larger table going.
  const available=p=>p.ws||p.bot
  function depart(r,p,t) {
    if(!game.lobby||r.players.length===1||(r.game&&r.players.filter(s=>!s.bot).length<=2))
      return end(r,p)
    if(p.ws) {
      p.ws.seat=null
      p.ws.close(1000)
      p.ws=null
    }
    if(!r.game) {
      r.players.splice(p.index,1)
      r.players.forEach((s,i)=>s.index=i)
      return game.lobby(r,t)
    }
    p.bot=true
    p.token=null
    if(r.frozen!=null&&r.players.every(available)) {
      r.deadline=null
      r.resumeAt=t+COUNTDOWN
      status(r,t)
    }
    game.replace(r,p,gameTime(r,t))
  }
  function status(r,t) {
    broadcast(r,{type:'recovery',now:gameTime(r,t),countdown:r.resumeAt?COUNTDOWN:null})
  }
  function freeze(r,t) {
    if(r.frozen==null) {
      r.frozen=t
      game.pause(r)
    }
    r.resumeAt=null
    r.deadline??=t+REJOIN
    status(r,t)
  }
  function dropped(ws,code) {
    const p=ws.seat
    if(!p||p.ws!==ws)return
    p.ws=null
    ws.seat=null
    const r=p.room
    const t=clock()
    if(code===1001||!r.players.every(s=>s.modern))return depart(r,p,t)
    if(game.lobby&&!r.game) {
      p.expires=t+REJOIN
      return game.lobby(r,t)
    }
    freeze(r,t)
  }
  function ping(ws,t) {
    ws.pingAt=t
    if(ws.seat.compact) {
      const stamp=Buffer.alloc(4)
      stamp.writeUInt32LE(Math.round(t*1000)>>>0)
      ws.pingStamp=stamp
    } else ws.pingStamp=Buffer.from(String(t))
    ws.ping(ws.pingStamp)
  }
  function attach(ws,r,p) {
    if(p.ws) {
      p.ws.seat=null
      p.ws.terminate()
    }
    p.expires=null
    ws.seat=p
    p.ws=ws
    p.meter=latencyMeter()
    if(p.modern)send(p,{type:'session',code:r.code,token:p.token,side:p.index,
      ...(p.compact?{hockey:3,now:gameTime(r,clock())}:{})})
    ping(ws,clock())
  }
  function seat(ws,r,a) {
    const p={room:r,index:r.players.length,modern:a.version===2,token:randomBytes(24).toString('hex')}
    game.identify?.(p,a)
    r.players.push(p)
    attach(ws,r,p)
  }
  function reopen(ws,r,a,t) {
    const p=r?.players.find(s=>!s.bot&&s.modern&&s.token===a.token)
    if(!p || (p.expires&&t>=p.expires) || (r.deadline&&t>=r.deadline))return write(ws,{type:'expired'})
    // Rebinding can beat the close callback on the old connection.
    if(p.ws&&(!game.lobby||r.game)) {
      if(!r.players.every(s=>s.modern))return write(ws,{type:'expired'})
      freeze(r,t)
    }
    attach(ws,r,p)
    if(!r.game) {
      if(game.lobby)return game.lobby(r,t)
      r.deadline=r.frozen=null
      return send(p,{type:'created',code:r.code,now:t})
    }
    if(r.players.every(available)) {
      r.deadline=null
      r.resumeAt=t+COUNTDOWN
    }
    status(r,t)
    game.sync(r,gameTime(r,t))
  }
  function entry(ws,a,t) {
    if(a.type==='create'&&rooms.size<limit) {
      let code=makeCode()
      while(rooms.has(code))code=makeCode()
      const r={code,players:[],created:t,delay:0,round:0}
      game.configure?.(r,a)
      rooms.set(code,r)
      run()
      seat(ws,r,a)
      if(game.lobby)return game.lobby(r,t)
      return write(ws,{type:'created',code})
    }
    const r=rooms.get(a.code)
    if(a.type==='resume')return reopen(ws,r,a,t)
    if(a.type!=='join'||!r||r.game||r.players.length>=(game.maxSeats||2)||!r.players[0].ws)
      return write(ws,{type:'unavailable'})
    seat(ws,r,a)
    if(game.lobby)return game.lobby(r,t)
    game.begin(r,t)
  }
  sockets.on('connection',ws=>{
    ws.on('error',()=>ws.terminate())
    ws.on('close',code=>dropped(ws,code))
    ws.lastSeen=clock()
    ws.on('pong',payload=>{
      if(!ws.seat||ws.pingAt==null||!payload.equals(ws.pingStamp))return
      ws.lastSeen=clock()
      ws.seat.meter.sample(ws.lastSeen-ws.pingAt)
      ws.pingAt=null
    })
    let tokens=burst,last=clock()
    ws.on('message',(data,binary)=>{
      if(ws.readyState!==WebSocket.OPEN)return
      const t=clock()
      tokens=Math.min(burst,tokens+rate*(t-last))-1
      last=t
      if(tokens<0)return ws.close(1008)
      let a
      try {
        if(binary&&ws.seat?.compact)a=game.decode(data,gameTime(ws.seat.room,t))
        else a=binary?decodeAction(data,hockey):JSON.parse(data)
      }
      catch {return ws.close(1003)}
      if(!a||typeof a.type!=='string')return
      const p=ws.seat
      if(!p)return entry(ws,a,t)
      const r=p.room,now=gameTime(r,t)
      if(a.type==='leave')return depart(r,p,t)
      if(a.type==='probe'&&Number.isFinite(a.at)) {
        const other=r.players.length===2?r.players[1-p.index]:null
        return send(p,{type:'echo',at:a.at,now,peer:other?.meter.rtt||0,frozen:r.frozen!=null})
      }
      if(!r.game&&game.lobby&&a.type==='deal'&&p.index===0&&r.players.length>=2&&r.players.every(available))
        return game.begin(r,now)
      if(r.game&&r.frozen==null)game.action(r,p,a,now)
    })
  })
  function tickRooms() {
    const t=clock()
    for(const r of rooms.values()) {
      if(game.lobby&&!r.game) {
        for(const p of r.players.filter(s=>s.expires&&t>=s.expires))depart(r,p,t)
      }
      if(r.deadline&&t>=r.deadline) {
        for(const p of r.players.filter(s=>!available(s))) {
          depart(r,p,t)
          if(!rooms.has(r.code))break
        }
        continue
      }
      if((!r.game&&t-r.created>900)||
          (r.game&&hockey&&t-r.start>1800)) {end(r);continue}
      if(!r.game)continue
      if(r.frozen!=null) {
        if(!r.resumeAt||t<r.resumeAt)continue
        r.delay+=t-r.frozen
        r.frozen=r.resumeAt=null
        broadcast(r,{type:'resumed',now:gameTime(r,t)})
        game.sync(r,gameTime(r,t))
      }
      game.tick(r,gameTime(r,t))
    }
  }
  // An empty server has nothing to tick. The first room starts the timer
  // and end() stops it with the last one.
  function run() {
    if(update)return
    update=setInterval(tickRooms,game.interval??(hockey?4:10))
    update.unref()
  }
  const heartbeat=setInterval(()=>{
    const t=clock()
    for(const ws of sockets.clients) {
      if(ws.readyState!==WebSocket.OPEN)continue
      if(t-ws.lastSeen>(ws.seat?3.5:10)) {
        dropped(ws)
        ws.terminate()
      } else if(ws.seat&&ws.pingAt==null)ping(ws,t)
    }
  },1000)
  heartbeat.unref()
  server.once('close',()=>{
    clearInterval(update)
    clearInterval(heartbeat)
    server.off('upgrade',upgrade)
    for(const ws of sockets.clients)ws.terminate()
    sockets.close()
  })
}

import { randomInt } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { match, DT, step, target, move } from '../shared/hockey.js'
import { validOrigin } from './origins.js'

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
const now=()=>performance.now()/1000
const send=(ws,data)=>{
  if (ws.readyState!==WebSocket.OPEN) return
  if (ws.bufferedAmount>65536) return ws.terminate()
  ws.send(JSON.stringify(data))
}

export function installHockey(server,hosts) {
  const sockets=new WebSocketServer({noServer:true,maxPayload:512,perMessageDeflate:false})
  const rooms=new Map()
  server.on('upgrade',(req,socket,head)=>{
    if (req.url!=='/hockey') return
    if (sockets.clients.size>=128 || !validOrigin(req,hosts)) return socket.destroy()
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws))
  })
  const both=(r,data)=>r.peers.forEach(ws=>send(ws,data))
  function sync(r) {
    const {phase,timer,puck,score,rally,best,fastest,players,event}=r.game
    both(r,{type:'state',phase,timer,puck,score,rally,best,fastest,players,event,round:r.round})
  }
  function begin(r) {
    r.game=match(null,r.round++%2)
    r.votes=new Set()
    r.tick=r.start=now()
    sync(r)
  }
  function leave(ws) {
    const r=ws.room
    if (!r) return
    rooms.delete(r.code)
    for(const peer of r.peers) {
      peer.room=null
      if (peer!==ws) send(peer,{type:'left'})
    }
  }
  sockets.on('connection',ws=>{
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>leave(ws))
    ws.alive=true
    ws.on('pong',()=>{ws.alive=true})
    let tokens=80,last=now()
    ws.on('message',raw=>{
      const t=now()
      tokens=Math.min(80,tokens+85*(t-last))-1
      last=t
      if (tokens<0) return ws.close(1008)
      let a
      try { a=JSON.parse(raw) } catch { return ws.close(1003) }
      if (!ws.room) {
        if (a?.type==='create') {
          let code=makeCode()
          while(rooms.has(code)) code=makeCode()
          ws.room={code,peers:[ws],round:0,start:t}
          rooms.set(code,ws.room)
          return send(ws,{type:'created',code})
        }
        if (a?.type!=='join') return
        const r=rooms.get(a.code)
        if (!r || r.peers.length!==1) return send(ws,{type:'unavailable'})
        r.peers.push(ws)
        ws.room=r
        r.peers.forEach((socket,side)=>send(socket,{type:'seat',side}))
        begin(r)
        return
      }
      const r=ws.room,i=r.peers.indexOf(ws)
      if (!r.game || a?.round!==r.round) return
      if (a.type==='input' && Number.isFinite(a.x) && Number.isFinite(a.y)) {
        move(r.game,i,{...target(i,a.x,a.y),held:a.held===true})
      }
      if (r.game.phase==='over' && a.type==='rematch' && !r.votes.has(i)) {
        r.votes.add(i)
        if (r.votes.size===2) begin(r)
        else both(r,{type:'vote',side:i})
      }
    })
  })
  const update=setInterval(()=>{
    const t=now()
    for(const r of rooms.values()) {
      const g=r.game
      if (t-r.start>(g?1800:900)) {r.peers.forEach(ws=>ws.close(1000)); continue}
      if (!g || g.phase==='over') continue
      r.tick=Math.max(r.tick,t-.1)
      while(r.tick+DT<=t) {step(g);r.tick+=DT}
      if (t-(r.sent||0)>1/45 || r.seq!==g.seq || g.phase!==r.phase) {
        r.sent=t
        r.seq=g.seq
        r.phase=g.phase
        sync(r)
      }
    }
  },8)
  const keepAlive=setInterval(()=>{
    for(const ws of sockets.clients) {
      if (!ws.alive || !ws.room) {ws.terminate();continue}
      ws.alive=false
      ws.ping()
    }
  },15000)
  update.unref()
  keepAlive.unref()
  server.once('close',()=>{
    clearInterval(update)
    clearInterval(keepAlive)
    for(const ws of sockets.clients) ws.terminate()
    sockets.close()
  })
}

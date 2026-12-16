import { randomInt, createHash } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { newMatch, swing, tick, hold } from '../shared/match.js'

import { EMOTES, kit, rules } from '../shared/arcade.js'

// A per-pair hash lets both browsers remember a rivalry across new rooms.
// The other player's original browser identifier never leaves the server.
function pairing(players) {
  return createHash('sha256').update(players.map(p=>p.id).sort().join(':')).digest('hex').slice(0,24)
}

const clock = () => performance.now()/1000
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode = () => Array.from({ length:6 }, () => alphabet[randomInt(alphabet.length)]).join('')

function send(ws, data) {
  if (ws.readyState !== WebSocket.OPEN) return
  if (ws.bufferedAmount > 64 * 1024) return ws.terminate()
  ws.send(JSON.stringify(data))
}

export function installRooms(server, hostname = '') {
  const rooms = new Map()
  const sockets = new WebSocketServer({ noServer:true, maxPayload:1024, perMessageDeflate:false })
  function upgrade(req, socket, head) {
    if (req.url !== '/play') return
    const host = req.headers.host
    if (sockets.clients.size >= 256 || (hostname && host !== hostname) ||
        req.headers.origin !== (hostname ? 'https://' : 'http://') + host) {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(req,socket,head,ws => sockets.emit('connection',ws))
  }
  server.on('upgrade',upgrade)

  function broadcast(room, data) {
    for (const client of room.players) send(client,data)
  }
  function sync(room) {
    for (const [player, client] of room.players.entries()) {
      send(client,{type:'state', player, game:room.game, pair:room.pair, now:clock(), latency:client.latency})
    }
  }
  function start(room) {
    room.rematch = new Set()
    room.pair = pairing(room.players)
    room.game = newMatch(clock(), null, room.game ? 1-room.game.first : 0, room.rules)
    room.game.kits = room.players.map(p=>p.gear)
    sync(room)
  }
  function closeRoom(ws) {
    const room = ws.room
    if (!room) return
    rooms.delete(room.code)
    for (const client of room.players) {
      client.room = null
      if (client !== ws) send(client,{type:'left'})
    }
  }

  sockets.on('connection',ws => {
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>closeRoom(ws))
    ws.alive = true
    ws.latency = 0
    ws.on('pong',()=>{
      ws.alive = true
      ws.latency = Math.min(.16, (clock() - ws.pingAt)/2)
    })
    ws.pingAt = clock()
    ws.ping()
    let tokens = 30, previous = clock()
    ws.on('message',payload=>{
      const now = clock()
      tokens = Math.min(30,tokens + (now-previous)*12)-1
      previous = now
      if (tokens < 0) return ws.close(1008)
      let action
      try { action = JSON.parse(payload) } catch { return ws.close(1003) }
      if (typeof action?.type !== 'string') return
      if (!ws.room) {
        ws.id = typeof action.id==='string' && /^[a-f0-9]{32}$/.test(action.id) ? action.id : makeCode()
        ws.gear = kit(action.gear)
        if (action.type === 'create') {
          let code = makeCode()
          while (rooms.has(code)) code = makeCode()
          ws.room = {code, players:[ws], game:null, created:now, rules:rules(action.rules)}
          rooms.set(code,ws.room)
          send(ws,{type:'created',code})
        } else if (action.type === 'join') {
          const room = rooms.get(action.code)
          if (!room || room.players.length !== 1) return send(ws,{type:'unavailable'})
          room.players.push(ws)
          ws.room = room
          start(room)
        }
        return
      }
      const room = ws.room, m = room.game
      if (!m) return
      const p = room.players.indexOf(ws)
      if (action.type==='emote') {
        if (m.phase==='flight' || !Number.isInteger(action.index) || !EMOTES[action.index]) return
        if (now < (ws.emoteAfter ?? 0)) return
        ws.emoteAfter = now+1.2
        broadcast(room,{type:'emote',player:p,index:action.index})
        return
      }
      if (m.phase === 'over') {
        if (action.type !== 'rematch') return
        room.rematch.add(p)
        if (room.rematch.size === 2) start(room)
        else broadcast(room,{type:'rematch',player:p})
        return
      }
      if (action.seq !== m.seq) return
      if (action.type === 'hold' && hold(m,p,now)) sync(room)
      if (action.type === 'release' && swing(m,p,now,action.aim,ws.latency)) sync(room)
    })
  })

  const update = setInterval(()=>{
    const now = clock()
    for (const room of rooms.values()) {
      if (room.game) {
        if (tick(room.game,now,room.players[room.game.turn].latency)) sync(room)
      } else if (now-room.created > 900) room.players[0].close(1000)
    }
  }, 16)
  const keepAlive = setInterval(()=>{
    for (const ws of sockets.clients) {
      if (!ws.alive || (!ws.room && clock()-ws.pingAt>14)) { ws.terminate(); continue }
      ws.alive = false
      ws.pingAt = clock()
      ws.ping()
    }
  }, 15000)
  update.unref()
  keepAlive.unref()
  server.once('close',()=>{
    clearInterval(keepAlive)
    clearInterval(update)
    for (const ws of sockets.clients) ws.terminate()
    sockets.close()
  })
}

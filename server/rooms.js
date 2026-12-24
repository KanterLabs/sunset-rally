import { createHash,randomUUID } from 'node:crypto'
import { newMatch, swing, tick, hold } from '../shared/match.js'
import { EMOTES, kit, rules } from '../shared/arcade.js'
import { inputTime } from '../shared/network.js'
import { encodePress } from '../shared/wire.js'
import { installArena,send,broadcast } from './arena.js'

function sync(r,now) {
  for(const p of r.players) {
    send(p,{type:'state',player:p.index,game:r.game,pair:r.pair,now,latency:p.meter.transit})
  }
}
function begin(r,now) {
  r.rematch=new Set()
  // A rivalry stays private to this pair of browsers.
  r.pair=createHash('sha256').update(r.players.map(p=>p.id).sort().join(':')).digest('hex').slice(0,24)
  r.game=newMatch(now,null,r.game?1-r.game.first:0,r.rules)
  r.game.kits=r.players.map(p=>p.gear)
  sync(r,now)
}
function action(r,p,a,now) {
  const i=p.index,m=r.game
  if(a.type==='emote') {
    if(m.phase==='flight'||!Number.isInteger(a.index)||!EMOTES[a.index]||now<(p.emoteAfter??0))return
    p.emoteAfter=now+1.2
    return broadcast(r,{type:'emote',player:i,index:a.index})
  }
  if(m.phase==='over') {
    if(a.type!=='rematch'||r.rematch.has(i))return
    r.rematch.add(i)
    if(r.rematch.size===2)begin(r,now)
    else broadcast(r,{type:'rematch',player:i})
    return
  }
  if(a.seq!==m.seq)return
  const at=Math.max(m.started,inputTime(now,a.at,p.meter))
  if(a.type==='hold'&&hold(m,i,at)) {
    if(r.players.every(s=>s.modern))broadcast(r,encodePress(i,m.seq,at))
    else sync(r,now)
  }
  if(a.type==='release'&&swing(m,i,Math.max(m.press[i]??0,at),a.aim))sync(r,now)
}
export function installRooms(server,hosts=[]) {
  installArena(server,hosts,{
    path:'/play',begin,sync,action,
    identify(p,a) {
      p.id=typeof a.id==='string'&&/^[a-f0-9]{32}$/.test(a.id)?a.id:randomUUID()
      p.gear=kit(a.gear)
    },
    configure(r,a){r.rules=rules(a.rules)},
    pause(r){if(r.game)r.game.press=[null,null]},
    tick(r,now) {
      if(tick(r.game,now,r.players[r.game.turn].meter.grace))sync(r,now)
    }
  })
}

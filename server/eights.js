import { randomInt } from 'node:crypto'
import { deal,handFor,play,choose,MAX_SEATS } from '../shared/eights.js'
import { installArena,send } from './arena.js'

function lobby(room,now) {
  const seats=room.players.map(p=>!!p.ws)
  for(const p of room.players)send(p,{type:'created',now,code:room.code,side:p.index,seats})
}
// A private hand never crosses the wire to another player, even after a
// reconnect. Votes and card counts are public. Only humans vote on a rematch.
function sync(room,now) {
  const bots=room.players.map(p=>!!p.bot)
  for(const p of room.players)if(!p.bot)send(p,{type:'state',now,...handFor(room.game,p.index),votes:[...room.votes],bots})
}
function begin(room,now) {
  room.players=room.players.filter(p=>!p.bot)
  room.players.forEach((p,i)=>p.index=i)
  room.votes=new Set()
  room.game=deal(++room.round,randomInt,room.players.length)
  sync(room,now)
}
function update(room,now) {
  if(room.game.winner!==null&&room.players.every(p=>p.bot||room.votes.has(p.index)))return begin(room,now)
  room.botAt=now+1
  sync(room,now)
}
export function installEights(server,hosts=[]) {
  installArena(server,hosts,{
    path:'/eights',begin,sync,lobby,maxSeats:MAX_SEATS,interval:100,
    pause(){},
    replace(room,p,now) {
      room.votes.delete(p.index)
      update(room,now)
    },
    tick(room,now) {
      const g=room.game
      if(g.winner!==null||!room.players[g.turn].bot||now<room.botAt)return
      play(g,g.turn,choose(handFor(g,g.turn),randomInt),randomInt)
      update(room,now)
    },
    action(room,seat,move,now) {
      const game=room.game
      if(move.round!==game.round||move.seq!==game.seq)return
      if(move.type==='rematch'&&game.winner!==null) {
        if(room.votes.has(seat.index))return
        room.votes.add(seat.index)
      } else if(!play(game,seat.index,move,randomInt))return
      update(room,now)
    }
  })
}

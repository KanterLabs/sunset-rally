import { match, DT, step, target, move, copyTable } from '../shared/hockey.js'
import { inputTime } from '../shared/network.js'
import { encodeTable } from '../shared/wire.js'
import { installArena,send,broadcast } from './arena.js'

function sync(r,now,periodic=false) {
  const g=r.game
  const table=encodeTable(g,r.round,r.tick,r.ack)
  for(const p of r.players) {
    send(p,p.modern?table:{type:'state',...g,round:r.round},periodic&&g.phase!=='over')
  }
}
function begin(r,now) {
  if(!r.round)for(const p of r.players)send(p,{type:'seat',side:p.index})
  r.game=match(null,r.round++%2)
  r.votes=new Set()
  r.tick=now
  r.start=performance.now()/1000
  r.ack=[0,0]
  r.accepted=[0,0]
  r.final=false
  r.seq=r.game.seq
  r.phase=r.game.phase
  r.history=[]
  r.inputs=[]
  r.frames=0
  sync(r,now)
}

// Re-run at most 14 fixed steps of free motion when a late input arrives.
// Any contact, score or serve seals the history. A client cannot replace an
// already committed collision, move faster, or change an earlier point.
function advance(r,inputs) {
  const g=r.game,phase=g.phase,seq=g.seq
  if(phase==='live') {
    r.history.push({before:copyTable(g),inputs})
    if(r.history.length>14)r.history.shift()
  }
  for(const {side,cmd} of inputs) {
    move(g,side,cmd)
    if(cmd.seq)r.ack[side]=Math.max(r.ack[side],cmd.seq)
  }
  const touched=step(g)
  if(seq!==g.seq||phase!==g.phase||touched)r.history.length=0
}
export function applyInput(r,side,cmd,at) {
  const history=r.history
  let back=Math.min(history.length,Math.max(0,Math.floor((r.tick-at)/DT)))
  // Preserve per-player ordering, including multiple packets in one update.
  if(r.inputs.some(input=>input.side===side))back=0
  while(back&&history.slice(-back).some(h=>h.inputs.some(input=>input.side===side)))back--
  const entry={side,cmd}
  if(!back){r.inputs.push(entry);return}
  const frames=history.splice(-back)
  r.game=frames[0].before
  frames[0].inputs.push(entry)
  for(const f of frames)advance(r,f.inputs)
}
function action(r,p,a,now) {
  const i=p.index
  if(a.round!==r.round)return
  if(a.type==='input'&&r.game.phase!=='over'&&Number.isFinite(a.x)&&Number.isFinite(a.y)) {
    if(p.modern) {
      if(!Number.isSafeInteger(a.seq)||a.seq<=r.accepted[i]||a.seq>0xffffffff)return
      r.accepted[i]=a.seq
    }
    const cmd={...target(i,a.x,a.y),held:a.held===true,seq:p.modern?a.seq:0}
    applyInput(r,i,cmd,inputTime(now,a.at,p.meter))
  }
  if(r.game.phase==='over'&&a.type==='rematch'&&!r.votes.has(i)) {
    r.votes.add(i)
    if(r.votes.size===2)begin(r,now)
    else broadcast(r,{type:'vote',side:i})
  }
}
export function installHockey(server,hosts=[]) {
  installArena(server,hosts,{
    path:'/hockey',begin,sync,action,
    pause(r) {
      if(!r.game)return
      r.inputs=[]
      r.accepted=[...r.ack]
      r.history=[]
      for(const p of r.game.players) {
        p.tx=p.x
        p.ty=p.y
        p.held=false
        p.armed=p.charge=0
      }
    },
    tick(r,now) {
      const g=r.game
      if(g.phase==='over'&&r.final)return
      r.tick=Math.max(r.tick,now-.1)
      while(r.tick+DT<=now) {
        advance(r,r.inputs)
        r.inputs=[]
        r.tick+=DT
        r.frames++
      }
      // Three 180 Hz physics steps per update, independent of timer drift.
      const change=r.seq!==g.seq||r.phase!==g.phase
      if(r.frames>=3||change) {
        r.frames%=3
        r.seq=g.seq
        r.phase=g.phase
        r.final=g.phase==='over'
        sync(r,now,!change)
      }
    }
  })
}

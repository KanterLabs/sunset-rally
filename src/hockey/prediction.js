import {copyTable,move,step,DT,clamp,MALLET_SPEED} from '../../shared/hockey.js'
import {point} from '../../shared/hockey-wire.js'

const MAX_STEPS=36

export function perspective(data,side) {
  if(!side)return data
  const turn=p=>({...p,x:-p.x,y:-p.y,vx:-p.vx,vy:-p.vy})
  const {event}=data
  return {...data,score:data.score.toReversed(),ack:data.ack.toReversed(),
    last:data.last<0?-1:1-data.last,
    players:data.players.toReversed().map(p=>({...turn(p),tx:-p.tx,ty:-p.ty})),
    puck:turn(data.puck),
    event:event?{...event,x:-event.x,y:-event.y,side:event.side<0?-1:1-event.side}:null}
}

// Sample a short history for the far handle. Use its actual server target
// for collisions, so visual interpolation never delays a puck response.
function opponent(samples,time,fallback) {
  for(let i=1;i<samples.length;i++) {
    const a=samples[i-1],b=samples[i]
    if(time>b.now||a.now===b.now)continue
    const t=clamp((time-a.now)/(b.now-a.now),0,1)
    return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
  }
  return fallback
}
export function predict(game,pending,cmd,now) {
  const sim=copyTable(game)
  // Keep local physics running across a slow update or a short stall.
  // Beyond 200 ms wait for a real puck position before simulating further.
  const frames=clamp(Math.round((now-game.now)/DT)+1,1,MAX_STEPS)
  let next=0
  for(let i=0;i<frames;i++) {
    const at=game.now+i*DT
    while(next<pending.length && pending[next].at<=at+DT)move(sim,0,pending[next++])
    if(i===frames-1)move(sim,0,cmd)
    // Don't invent a serve or commit a predicted goal.
    if(sim.phase==='ready')sim.timer=Math.max(sim.timer,2*DT)
    step(sim)
    if(sim.phase!==game.phase)break
  }
  return {...game,players:sim.players,puck:sim.puck}
}

function corrected(before,after,dt,speed) {
  if(!before||Math.hypot(after.x-before.x,after.y-before.y)>2.5)return after
  const k=1-Math.exp(-dt*speed)
  return {...after,x:before.x+(after.x-before.x)*k,y:before.y+(after.y-before.y)*k}
}
export function prediction() {
  let pending=[],samples=[],previous=null,seq=0,prior=null,lastSent=-Infinity
  return {
    update(game,received) {
      seq=Math.max(seq,game.ack[0])
      pending=pending.filter(c=>c.seq>game.ack[0])
      if(samples.length&&samples.at(-1).phase!==game.phase) {
        samples=[]
        previous=null
      }
      samples.push({...game.players[1],phase:game.phase,now:game.now,received})
      if(samples.length>12)samples.shift()
    },
    input(game,cmd,remote,force=false) {
      const at=remote.now()
      const coords=point(cmd.x,cmd.y)
      const edge=force||!prior||prior.held!==cmd.held
      const action={...cmd,seq:seq+1,round:game.round,at,age:Math.max(0,at-game.now)}
      // Sample locally on every frame, even at 10 network updates/s. Group
      // unsent samples under the next acknowledgement for replay only.
      const last=pending.at(-1)
      if(!last||last.x!==cmd.x||last.y!==cmd.y||last.held!==cmd.held) {
        pending.push(action)
        if(pending.length>64)pending.shift()
      }
      if(!edge&&(coords===prior.coords||remote.queued||at-lastSent<1/(game.rate||60)-.0015))return
      if(!remote.send('input',action,at))return
      seq=action.seq
      prior={coords,held:cmd.held}
      lastSent=at
    },
    frame(game,cmd,remote,dt) {
      if(game.phase==='over')return game
      this.input(game,cmd,remote)
      if(game.phase==='goal')return game
      const now=remote.now(),view=predict(game,pending,cmd,now)
      const delay=Math.max(.034,1/(game.rate||60)+.008)
      const far=opponent(samples,game.now+(now-samples.at(-1).received)-delay,view.players[1])
      view.players[1]=corrected(previous?.players[1],far,dt,63)
      const before=previous?.players[0]
      if(before&&now-game.now>MAX_STEPS*DT) {
        // A prolonged stall freezes the puck. Keep tracking the finger
        // locally without inventing any more collisions or points.
        const dx=cmd.x-before.x,dy=(game.phase==='ready'?Math.max(1.36,cmd.y):cmd.y)-before.y
        const k=Math.min(1,dt*MALLET_SPEED/(Math.hypot(dx,dy)||1))
        view.players[0].x=before.x+dx*k
        view.players[0].y=before.y+dy*k
      } else view.players[0]=corrected(before,view.players[0],dt,130)
      view.puck=corrected(previous?.puck,view.puck,dt,95)
      previous=view
      return view
    }
  }
}

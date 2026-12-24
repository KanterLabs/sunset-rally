import {copyTable,move,step,DT,clamp} from '../../shared/hockey.js'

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
  const frames=clamp(Math.round((now-game.now)/DT)+1,1,24)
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
      if(!force && (at-lastSent<.015 || prior&&cmd.x===prior.x&&cmd.y===prior.y&&cmd.held===prior.held))return
      const action={...cmd,seq:++seq,round:game.round,at}
      if(!remote.send('input',action,at))return
      prior=action
      lastSent=at
      pending.push(action)
      if(pending.length>32)pending.shift()
    },
    frame(game,cmd,remote,dt) {
      if(game.phase==='over')return game
      this.input(game,cmd,remote)
      if(game.phase==='goal')return game
      const now=remote.now(),view=predict(game,pending,cmd,now)
      const far=opponent(samples,game.now+(now-samples.at(-1).received)-.034,view.players[1])
      view.players[1]=corrected(previous?.players[1],far,dt,63)
      view.players[0]=corrected(previous?.players[0],view.players[0],dt,130)
      view.puck=corrected(previous?.puck,view.puck,dt,95)
      previous=view
      return view
    }
  }
}

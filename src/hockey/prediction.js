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
function opponent(samples,time) {
  for(let i=1;i<samples.length;i++) {
    const a=samples[i-1],b=samples[i]
    if(time>b.now||a.now===b.now)continue
    const t=clamp((time-a.now)/(b.now-a.now),0,1)
    return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
  }
  // Hold at the end of a gap. Jumping to the predicted target here
  // makes the handle snap back when interpolation resumes.
  return samples.at(-1)
}

// Advance on display frames. Slew small clock and buffer changes instead
// of jumping to a new time every time a packet arrives.
function advance(time,target,dt) {
  if(time==null||Math.abs(target-time-dt)>.2)return target
  const next=time+dt
  return next+clamp((target-next)*dt*5,-dt*.1,dt*.1)
}
export function predict(game,pending,cmd,now) {
  const sim=copyTable(game)
  // Keep local physics running across a slow update or a short stall.
  // Beyond 200 ms wait for a real puck position before simulating further.
  const exact=clamp((now-game.now)/DT+1,1,MAX_STEPS)
  const frames=Math.ceil(exact-1e-8)
  let next=0
  for(let i=0;i<frames;i++) {
    const at=game.now+i*DT
    while(next<pending.length && pending[next].at<=at+DT)move(sim,0,pending[next++])
    if(i===frames-1)move(sim,0,cmd)
    // Don't invent a serve or commit a predicted goal.
    if(sim.phase==='ready')sim.timer=Math.max(sim.timer,2*DT)
    const {x,y}=sim.puck
    step(sim)
    if(sim.phase!==game.phase)break
    // Draw between adjacent physics steps on 90/120/144 Hz displays.
    // The fractional position never feeds back into a collision.
    if(i===frames-1) {
      sim.puck.x+=(x-sim.puck.x)*(frames-exact)
      sim.puck.y+=(y-sim.puck.y)*(frames-exact)
    }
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
  let displayTime,opponentTime,transit,tick
  return {
    update(game,received) {
      seq=Math.max(seq,game.ack[0])
      pending=pending.filter(c=>c.seq>game.ack[0])
      const phase=samples.at(-1)?.phase
      if(phase&&phase!==game.phase&&!(phase==='ready'&&game.phase==='live')) {
        samples=[]
        previous=null
        displayTime=opponentTime=transit=tick=undefined
      }
      // Compact timestamps round each tick to a millisecond. Recover the
      // spacing of the server's fixed steps, resetting after a discontinuity.
      const aligned=tick==null?game.now:tick+Math.round((game.now-tick)/DT)*DT
      tick=Math.abs(aligned-game.now)>.0011?game.now:aligned
      const age=clamp(received-game.now,0,.2)
      transit=transit==null?age:transit+clamp(age-transit,-.02,.02)*.12
      samples.push({...game.players[1],phase:game.phase,now:tick})
      if(samples.length>12)samples.shift()
    },
    input(game,cmd,remote,force=false) {
      const at=remote.now()
      const coords=point(cmd.x,cmd.y)
      const edge=force||!prior||prior.held!==cmd.held
      const action={...cmd,seq:seq+1,round:game.round,at,age:Math.max(0,at-game.now)}
      // Sample locally on every frame, even at 10 network updates/s. Group
      // unsent samples under the next acknowledgement for replay only.
      // Keep replay in input order when the clock steps back. A future
      // timestamp at the front would also block every move behind it.
      for(let i=pending.length-1;i>=0&&pending[i].at>at;i--)pending[i].at=at
      const last=pending.at(-1)
      if(!last||last.x!==cmd.x||last.y!==cmd.y||last.held!==cmd.held) {
        pending.push(action)
        if(pending.length>64)pending.shift()
      }
      // A clock correction can put lastSent in the future. Don't wait for it.
      const early=at>=lastSent&&at-lastSent<1/(game.rate||60)-.0015
      if(!edge&&(coords===prior.coords||remote.queued||early))return
      if(!remote.send('input',action,at))return
      seq=action.seq
      prior={coords,held:cmd.held}
      lastSent=at
    },
    frame(game,cmd,remote,dt) {
      if(game.phase==='over')return game
      this.input(game,cmd,remote)
      if(game.phase==='goal')return game
      const now=remote.now()
      displayTime=advance(displayTime,now,dt)
      const view=predict(game,pending,cmd,displayTime+(game.now-tick))
      const delay=Math.max(.034,1/(game.rate||60)+.008)
      opponentTime=advance(opponentTime,now-transit-delay,dt)
      const far=opponent(samples,opponentTime)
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

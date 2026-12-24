// The CPU and the two-player server share this fixed-step table in rink units.
// Player 0 is at positive y. A guest sees exactly the same rink turned 180°.
export const W=5, H=8, R=.755, PUCK=.415, GOAL=1.85, DT=1/180, WIN=7
export const MALLET_SPEED=28
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
export const target=(side,x,y)=>side?{x:-x,y:-y}:{x,y}
const speed=(x,y)=>Math.hypot(x,y)
const sign=i=>i?-1:1

function paddle(side) {
  const y=sign(side)*5.88
  return {x:0,y,tx:0,ty:y,vx:0,vy:0,held:false,charge:0,cool:0,armed:0}
}
export function match(cpu=null,serve=0) {
  return {players:[paddle(0),paddle(1)],puck:{x:0,y:0,vx:0,vy:0},
    phase:'ready',timer:2.15,score:[0,0],serve,rally:0,best:0,fastest:0,
    cpu,think:0,seq:0,event:null,quiet:0,idle:0,banks:0,last:-1}
}
export function move(m,i,input) {
  if (!Number.isFinite(input?.x) || !Number.isFinite(input?.y) || m.phase==='over') return
  const p=m.players[i],s=sign(i)
  p.tx=clamp(input.x,R-W,W-R)
  p.ty=s*clamp(s*input.y,R,H-R)
  if (p.held && !input.held && p.charge>.1) p.armed=.36
  p.held=input.held===true
}
const post=(m,kind,side=-1)=>{m.event={kind,side,id:++m.seq,x:m.puck.x,y:m.puck.y}}
function position(p,max) {
  // Bound each step, even when a touchscreen target jumps across the rink.
  const x=p.tx-p.x,y=p.ty-p.y
  const ratio=Math.min(1/DT,max/(speed(x,y)||1))
  p.vx=x*ratio
  p.vy=y*ratio
  p.x+=p.vx*DT
  p.y+=p.vy*DT
  p.cool=Math.max(0,p.cool-DT)
  p.armed=Math.max(0,p.armed-DT)
  if (p.held && p.cool===0) p.charge=Math.min(1,p.charge+DT*1.28)
  else if (!p.armed) p.charge=Math.max(0,p.charge-4*DT)
}

function opponent(m,random) {
  m.think-=DT
  if (m.think>0) return
  const c=m.cpu,b=m.puck,p=m.players[1]
  m.think=[.252,.148,.081][c]
  const miss=(random()-.5)*[2.62,1.61,.72][c]
  const incoming=b.vy<-.3
  let x=b.x*.45,y=-6.05
  if (incoming) {
    // Fold the predicted crossing across both side rails.
    const wall=W-PUCK
    const eta=clamp((y+R+PUCK-b.y)/b.vy,0,[.13,.31,.53][c])
    const line=b.x+b.vx*eta
    x=wall-Math.abs(((line+wall)%(4*wall)+4*wall)%(4*wall)-2*wall)+miss
  }
  const tackle=b.y<-.26 && (b.vy>-4 || b.y<[-4.8,-3.31,-2.18][c])
  if (tackle) {
    x=b.x*1.095+miss*.44+b.vx*.042
    y=b.y+.33
    if (b.y<p.y-.15) {
      // Recover behind the puck instead of steering it into the CPU goal.
      y=-H+R
      x=b.x+(b.x<0?1:-1)*1.4
    }
  }
  move(m,1,{x,y,held:c>0 && (c===2 || m.rally>3) && !p.cool})
}

function goal(m,side) {
  const b=m.puck
  b.y=sign(1-side)*(H+PUCK)
  b.vx=b.vy=0
  m.serve=1-side
  m.score[side]++
  m.phase=m.score[side]>=WIN?'over':'goal'
  m.timer=1.31
  post(m,'goal',side)
  m.event.bank=m.last===side && m.banks>0
  m.event.own=m.last===1-side
}

function rails(m) {
  const b=m.puck,s=Math.sign(b.y)||1
  let hit=false
  if (Math.abs(b.x)>W-PUCK) {
    const side=Math.sign(b.x)
    b.x=side*(W-PUCK)
    if (b.vx*side>0) {b.vx*=-.98;hit=true;m.banks++}
  }
  if (Math.abs(b.y)>H-PUCK) {
    // Closest point of the solid end rail, including the rounded post edge.
    const px=(Math.sign(b.x)||1)*Math.max(Math.abs(b.x),GOAL)
    if (Math.abs(b.y)>=H && Math.abs(b.x)>=GOAL) b.y=s*(H-.001)
    const dx=b.x-px,dy=b.y-s*H,d=speed(dx,dy)
    if (d<PUCK && d>0) {
      const nx=dx/d,ny=dy/d,v=b.vx*nx+b.vy*ny
      b.x=px+nx*PUCK
      b.y=s*H+ny*PUCK
      if (v<0) {b.vx-=1.97*v*nx;b.vy-=1.97*v*ny;hit=true}
    }
    if (Math.abs(b.y)>H+PUCK) return goal(m,s===1?1:0)
  }
  if (hit && m.quiet<=0) {post(m,'rail');m.quiet=.05}
  return hit
}
function contact(m,p,i) {
  const b=m.puck,dx=b.x-p.x,dy=b.y-p.y,d=speed(dx,dy)
  if (d>=R+PUCK) return
  const nx=d?dx/d:0,ny=d?dy/d:-sign(i)
  b.x=p.x+nx*(R+PUCK+.002)
  b.y=p.y+ny*(R+PUCK+.002)
  // If pinned against a rail slide tangentially out of the pinch. Pushing
  // a disc directly through the cushion would leave it trapped next tick.
  const clearance=R+PUCK+.002
  let pinX=false,pinY=false
  if (Math.abs(b.x)>W-PUCK) {
    pinX=true
    b.x=Math.sign(b.x)*(W-PUCK)
    b.y=p.y+(Math.sign(dy)||-sign(i))*Math.sqrt(Math.max(0,clearance**2-(b.x-p.x)**2))
  }
  if (Math.abs(b.y)>H-PUCK && Math.abs(b.x)>=GOAL) {
    pinY=true
    b.y=sign(i)*(H-PUCK)
    b.x=p.x+(Math.sign(dx)||-Math.sign(p.x))*Math.sqrt(Math.max(0,clearance**2-(b.y-p.y)**2))
  }
  if (Math.abs(b.x)>W-PUCK || (pinX && pinY)) {
    // Only the inward tangent is clear at a corner.
    b.x=Math.sign(p.x)*(W-PUCK)
    b.y=p.y-sign(i)*Math.sqrt(Math.max(0,clearance**2-(b.x-p.x)**2))
    b.vx=-Math.sign(p.x)*1.5
    b.vy=-sign(i)*Math.max(9,Math.abs(b.vy))
    return
  }
  const approach=(b.vx-p.vx)*nx+(b.vy-p.vy)*ny
  if (approach>=0 || (m.last===i && m.hitLock>0)) return
  const push=clamp(p.vx*nx+p.vy*ny,0,18)
  const normal=b.vx*nx+b.vy*ny
  const slam=p.charge>.28 && !p.cool
  let vx=b.vx-normal*nx+nx*(Math.max(3,-normal)+push*.86)
  let vy=b.vy-normal*ny+ny*(Math.max(3,-normal)+push*.86)
  vx+=p.vx*.19
  vy+=p.vy*.19
  const v=speed(vx,vy)
  const power=clamp(Math.max(8.6,v)*1.023+(slam?12*p.charge:0),8.6,slam?32:23)
  if(pinX) {vx=-Math.sign(b.x)*.13;vy=Math.sign(b.y-p.y)}
  if(pinY) {vy=-Math.sign(b.y)*.13;vx=Math.sign(b.x-p.x)}
  const length=speed(vx,vy)
  b.vx=vx*power/length
  b.vy=vy*power/length
  if (slam) {p.charge=p.armed=0;p.cool=2.6}
  m.rally++
  m.best=Math.max(m.best,m.rally)
  m.fastest=Math.max(m.fastest,power)
  m.last=i
  m.banks=0
  m.hitLock=.055
  m.quiet=.06
  post(m,slam?'slam':'hit',i)
}
export function step(m,random=Math.random) {
  if (m.phase==='over') return
  const b=m.puck
  if (m.phase==='goal') {
    if ((m.timer-=DT)<=0) {
      Object.assign(b,{x:0,y:0,vx:0,vy:0})
      // A motionless online pointer sends no new packets between points.
      // Keep its target, but start a fresh charge and clear the cooldown.
      m.players=m.players.map(({tx,ty,held},i)=>i===1 && m.cpu!==null
        ?paddle(i):{...paddle(i),tx,ty,held})
      m.think=m.idle=m.rally=m.banks=0
      m.last=-1
      m.phase='ready'
      m.timer=1.32
    }
    return
  }
  if (m.cpu!==null && m.phase==='live') opponent(m,random)
  position(m.players[0],MALLET_SPEED)
  position(m.players[1],m.cpu===null?MALLET_SPEED:[4.6,7.55,10.8][m.cpu])
  if (m.phase==='ready') {
    m.players[0].y=Math.max(m.players[0].y,1.36)
    m.players[1].y=Math.min(m.players[1].y,-1.36)
    if ((m.timer-=DT)>0) return
    b.vx=(random()>.5?1:-1)*(.47+random()*.91)
    b.vy=sign(m.serve)*7.6
    m.phase='live'
    post(m,'serve')
  }
  m.quiet-=DT
  m.hitLock=(m.hitLock||0)-DT
  b.x+=b.vx*DT
  b.y+=b.vy*DT
  const drag=1-(speed(b.vx,b.vy)>10?.132:.035)*DT
  b.vx*=drag
  b.vy*=drag
  // Report even silent contacts, so server replay cannot cross a collision.
  let touched=rails(m)
  if (m.phase!=='live') return true
  for(let i=0;i<2;i++) {
    const p=m.players[i]
    if (speed(b.x-p.x,b.y-p.y)<R+PUCK) {
      touched=true
      contact(m,p,i)
    }
  }
  touched=rails(m)||touched
  // A pinned or nearly horizontal puck gets a nudge into open space.
  m.idle=Math.abs(b.vy)<1.45 || speed(b.vx,b.vy)<4 ? m.idle+DT : 0
  if (m.idle>1.2) {
    b.vx=(b.x>0?-1:1)*(3+random()*3)
    b.vy=(b.y>0?-1:1)*7
    m.idle=0
    return true
  }
  return touched
}

// Keep the small, mutable physics state independent for replay and prediction.
// Score and event effects are only ever committed by the authoritative game.
export function copyTable(m) {
  return {...m,score:[...m.score],puck:{...m.puck},players:m.players.map(p=>({...p}))}
}

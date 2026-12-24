import { W,H,GOAL,R,PUCK } from '../../shared/hockey.js'
import { renderScale } from '../world/resolution.js'
import { night } from '../launcher/night.js'

const $=id=>document.getElementById(id)
const blue='#31eaff',pink='#ff367e'
const colors=[blue,pink]
const quality=renderScale()
let scale=1
export let layout
const tau=Math.PI*2
export function locate(x,y) {
  const {cx,cy,unit,wide}=layout
  const a=(x-cx)/unit,b=(y-cy)/unit
  return wide?{x:b,y:-a}:{x:a,y:b}
}
function disk(c,x,y,r,fill,outline,width=.05) {
  c.beginPath();c.arc(x,y,r,0,tau)
  if(fill){c.fillStyle=fill;c.fill()}
  if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke()}
}
function path(c,points,col,size) {
  c.beginPath();c.moveTo(...points[0])
  for(let i=1;i<points.length;i++) c.lineTo(...points[i])
  c.lineWidth=size;c.strokeStyle=col;c.stroke()
}
function radial(c,x,y,r,col) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
function box(c,x,y,w,h,r,fill) {
  c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
}
function transform(c) {
  const {wide}=layout
  const pixel=layout.pixel*(c.canvas.id==='surface'?scale:1)
  c.setTransform(pixel,0,0,pixel,c.canvas.width/2,c.canvas.height/2)
  if(wide)c.rotate(Math.PI/2)
}
export function resize(playing) {
  night($('sky'),true)
  const w=innerWidth,h=innerHeight,portrait=w<=h
  const wide=playing?!portrait:portrait
  const min=Number.parseFloat(getComputedStyle(document.querySelector('header')).top)
  const top=playing?(wide && h<541?min+51:min+Math.max(67,Math.min(102,h*.084))):0
  const bottom=playing?(wide && h<541?5:Math.max(42,h*.055)):0
  const cx=playing||portrait?w/2:w*.729
  const cy=playing?(h+top-bottom)/2:portrait?h*.451:h*.515
  const sx=playing?w-4:portrait?w*.88:w*.478
  const sy=playing?h-top-bottom:portrait?h*.352:h*.829
  const width=2*(W+.67),length=2*(H+.69)
  const widthU=wide?length:width,heightU=wide?width:length
  const unit=Math.max(4,Math.min(sx/widthU,sy/heightU))
  const pixel=Math.min(unit*Math.max(1,Math.min(2,devicePixelRatio)),115)
  scale=quality(0)
  layout={unit,pixel,wide,cx,cy,widthU,heightU}
  const holder=$('table')
  Object.assign(holder.style,{width:widthU*unit+'px',height:heightU*unit+'px',
    top:cy-heightU*unit/2+'px',left:cx-widthU*unit/2+'px'})
  $('round').style.top=cy+'px'
  for(const name of ['ice','surface']) {
    const canvas=$(name)
    const d=name==='surface'?pixel*scale:pixel
    canvas.width=Math.ceil(widthU*d);canvas.height=Math.ceil(heightU*d)
  }
  drawIce($('ice').getContext('2d'))
}
function drawIce(c) {
  transform(c)
  const {pixel}=layout
  c.save()
  const bevel=c.createLinearGradient(-5,-7,5,7)
  ;['#aeafff','#3b3992','#101638','#5876c7','#091232'].forEach((col,i)=>bevel.addColorStop(i/4,col))
  box(c,-5.54,-8.51,11.08,17.14,.91,'#020516')
  box(c,-5.5,-8.54,11,17.06,.86,bevel)
  box(c,-5.42,-8.46,10.84,16.88,.8,'#10163b')
  box(c,-5.18,-8.18,10.36,16.36,.54,'#060824')
  c.save()
  box(c,-5,-8,10,16,.36,'#111d4d')
  c.clip()
  radial(c,0,-6,9,'#750f6063')
  radial(c,0,6,9,'#0574a463')
  radial(c,0,0,5,'#152a6999')
  c.fillStyle='#0206209e'
  c.beginPath()
  for(let x=-4.94;x<5;x+=.225)for(let y=-7.94;y<8;y+=.225){
    c.moveTo(x+.019,y);c.arc(x,y,.019,0,tau)
  }
  c.fill()
  for(let i=0;i<2;i++){
    const color=colors[i]
    c.save()
    if(i)c.rotate(Math.PI)
    radial(c,0,8,5,color+'47')
    const line=color+'69'
    path(c,[[-5,3.18],[5,3.18]],line,.05)
    disk(c,0,8,2.38,color+'10',color+'a1',.07)
    disk(c,0,8,2.14,null,color+'5a',.034)
    for(const x of [-3.17,3.17]){
      disk(c,x,5,.88,null,line,.048)
      disk(c,x,5,.14,color+'99')
      for(const s of [-1,1]){
        path(c,[[x+s*.72,5],[x+s*1.02,5]],line,.04)
        path(c,[[x,5+s*.72],[x,5+s*1.02]],line,.04)
      }
    }
    c.restore()
  }
  path(c,[[-5,0],[5,0]],'#bcb9ff92',.055)
  disk(c,0,0,1.75,'#1c2056','#bdbaf999',.072)
  disk(c,0,0,1.57,null,'#94aff65e',.03)
  c.save()
  if(layout.wide)c.rotate(-Math.PI/2)
  c.fillStyle='#747cd998'
  c.beginPath();c.moveTo(-.12,-.94);c.lineTo(.7,-.94);c.lineTo(.06,-.13);c.lineTo(.65,-.13);c.lineTo(-.58,1.02);c.lineTo(-.16,.17);c.lineTo(-.61,.17);c.fill()
  c.restore()
  c.restore()
  for(let i=0;i<2;i++){
    const color=colors[i]
    c.save()
    if(i)c.rotate(Math.PI)
    for(const s of [-1,1]){
      c.save();c.scale(s,1)
      c.lineCap='round'
      c.beginPath();c.moveTo(5.055,.12);c.lineTo(5.055,7.61);c.arcTo(5.055,8.055,4.61,8.055,.445);c.lineTo(GOAL,8.055)
      c.lineWidth=.13;c.strokeStyle=color;c.shadowBlur=pixel*.28;c.shadowColor=color
      c.stroke();c.stroke();c.shadowBlur=0;c.lineWidth=.048;c.strokeStyle='#ffffffdf';c.stroke()
      for(let j=0;j<3;j++) {
        path(c,[[5.26,1.2+2.55*j],[5.26,1.88+2.55*j]],color,.066)
      }
      for(let j=0;j<5;j++)path(c,[[2.44+j*.26,8.32],[2.55+j*.26,8.2]],color+'cc',.067)
      disk(c,5.24,7.82,.076,'#03091e','#626da5',.03)
      c.restore()
    }
    box(c,-GOAL,7.99,GOAL*2,.47,.11,'#03051a')
    c.shadowColor=color;c.shadowBlur=pixel*.31
    box(c,-GOAL,8.37,GOAL*2,.091,.04,color)
    c.shadowBlur=0
    for(let x=-GOAL+.11;x<GOAL;x+=.23)
      path(c,[[x,8.17],[x,8.31]],color+'9a',.06)
    c.restore()
  }
  c.restore()
}

// Cache lighting and geometry. A frame only draws three sprites and moving effects.
let sprites=[],particles=[],trail=[],lastTime=0
export function setSprites(frames) { sprites=frames }
export function resetFX(){particles=[];trail=[]}
export function burst(event,motion) {
  if(!motion)return
  const goal=event.kind==='goal'
  const color=event.side>=0?colors[event.side]:'#fff6b4'
  const n=goal?85:event.kind==='slam'?29:event.kind==='hit'?12:6
  for(let j=0;j<n*scale;j++){
    const a=tau*Math.random(),v=(goal?15:8)*(.4+Math.random())
    particles.push({x:event.x,y:event.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,
      t:goal?.5+Math.random()*.48:.12+Math.random()*.22,color:j%3?color:'#fff8af'})
  }
}
export function draw(m,time,motion) {
  const c=$('surface').getContext('2d')
  const dt=Math.min(.055,(time-lastTime)/1000)
  lastTime=time
  const factor=quality(dt)
  if(factor!==scale) {
    scale=factor
    const {widthU,heightU,pixel}=layout
    c.canvas.width=Math.ceil(widthU*pixel*scale)
    c.canvas.height=Math.ceil(heightU*pixel*scale)
  }
  c.resetTransform()
  c.clearRect(0,0,c.canvas.width,c.canvas.height)
  transform(c)
  const b=m.puck
  if(m.phase==='live'&&motion) {
    trail.push({x:b.x,y:b.y,t:.15})
    trail=trail.filter(s=>(s.t-=dt)>0)
    for(let i=1;i<trail.length;i++) {
      const s=trail[i],p=trail[i-1]
      c.globalAlpha=s.t*4
      c.lineCap='round'
      path(c,[[p.x,p.y],[s.x,s.y]],m.event?.kind==='slam'?colors[m.event.side]:'#ffb335',s.t*4)
    }
    c.globalAlpha=1
  } else trail=[]
  function piece(p,i,r) {
    c.save()
    c.translate(p.x,p.y)
    if(layout.wide)c.rotate(-Math.PI/2)
    const color=i===2?'#ffb329':colors[i]
    if(scale>.6)radial(c,0,0,r*2.05,color+'74')
    disk(c,.06,.14,r*1.02,'#050626bc')
    if(sprites[i]) c.drawImage(sprites[i],-r*1.22,-r*1.22,r*2.44,r*2.44)
    else {
      const g=c.createRadialGradient(-r*.36,-r*.37,.03,0,0,r)
      g.addColorStop(0,'#fff');g.addColorStop(.36,color);g.addColorStop(.65,'#0a0c36');g.addColorStop(.86,color);g.addColorStop(1,'#10113c')
      disk(c,0,0,r,g,color,.044)
    }
    if(i===2) {
      c.fillStyle='#ffdd60';c.beginPath()
      c.moveTo(-.02,-.245);c.lineTo(.155,-.245);c.lineTo(.016,-.03);c.lineTo(.159,-.03)
      c.lineTo(-.112,.235);c.lineTo(-.035,.045);c.lineTo(-.145,.045);c.fill()
    } else if(p.charge || p.cool>0) {
      const charge=p.cool?1-p.cool/2.6:p.charge
      disk(c,0,0,r+.122,null,'#020821bf',.12)
      c.lineWidth=p.cool?.05:.096;c.strokeStyle=p.cool?color:charge>.97?'#ffef67':'#ffffff'
      c.beginPath();c.arc(0,0,r+.122,-Math.PI/2,charge*tau-Math.PI/2);c.stroke()
    }
    c.restore()
  }
  m.players.forEach((p,i)=>piece(p,i,R))
  if(m.phase!=='goal' && m.phase!=='over')piece(b,2,PUCK)
  particles=particles.filter(s=>(s.t-=dt)>0)
  for(const s of particles) {
    s.x+=s.vx*dt;s.y+=s.vy*dt
    s.vx*=.967;s.vy*=.967
    c.globalAlpha=Math.min(1,s.t*5)
    path(c,[[s.x,s.y],[s.x+s.vx*.024,s.y+s.vy*.024]],s.color,.066)
  }
  c.globalAlpha=1
}

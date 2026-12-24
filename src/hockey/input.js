import { R,W,H,clamp } from '../../shared/hockey.js'
import { layout,locate } from './rink.js'

// Each finger owns its seat until lift, even when crossing the center line.
export function controls(active,local,unlock,chargeChanged) {
  const fingers=new Map(),keys=new Set()
  const commands=[{},{}]
  const field=document.getElementById('surface')
  const bindings=[['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'],['KeyA','KeyD','KeyW','KeyS','ShiftLeft']]
  function reset() {
    fingers.clear();keys.clear()
    commands.forEach((p,i)=>Object.assign(p,{x:0,y:(i?-1:1)*5.88,held:false}))
  }
  reset()
  function aim(e,i,held) {
    const pointer=e.pointerType==='touch'
    const s=i?-1:1
    const offset=pointer?s*clamp(layout.unit*1.42,35,73):0
    const {x,y}=locate(e.clientX+(layout.wide?offset:0),e.clientY-(layout.wide?0:offset))
    Object.assign(commands[i],{x:clamp(x,R-W,W-R),y:s*clamp(y*s,R,H-R),held})
  }
  field.onpointerdown=e=>{
    if (!active() || e.button!==0) return
    e.preventDefault();unlock()
    const i=local()&&e.pointerType!=='mouse'&&locate(e.clientX,e.clientY).y<0?1:0
    if ([...fingers.values()].includes(i)) return
    field.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,i)
    aim(e,i,true)
    if(i===0)chargeChanged()
  }
  field.onpointermove=e=>{
    if (!active()) return
    const i=fingers.get(e.pointerId)
    if(i!==undefined) aim(e,i,true)
    else if(e.pointerType==='mouse') aim(e,0,false)
  }
  function lift(e) {
    const i=fingers.get(e.pointerId)
    if(i===undefined)return
    fingers.delete(e.pointerId)
    if(e.type==='pointerup') aim(e,i,false)
    commands[i].held=false
    if(i===0)chargeChanged()
  }
  field.onpointerup=field.onpointercancel=field.onlostpointercapture=lift
  window.addEventListener('keydown',e=>{
    if(e.repeat || !active() || !bindings.some(a=>a.includes(e.code)))return
    e.preventDefault();keys.add(e.code)
    unlock()
    if(e.code==='Space')chargeChanged()
  })
  window.addEventListener('keyup',e=>{
    if(keys.delete(e.code)&&e.code==='Space')chargeChanged()
  })
  function release() {
    keys.clear();fingers.clear()
    for(const p of commands)p.held=false
  }
  window.addEventListener('blur',()=>{
    const held=commands[0].held||keys.has('Space')
    release()
    if(held)chargeChanged()
  })
  function read(i,dt) {
    const [l,r,u,d,power]=bindings[i]
    const dx=Number(keys.has(r))-Number(keys.has(l)),dy=Number(keys.has(d))-Number(keys.has(u))
    const length=dt*12/(Math.hypot(dx,dy)||1),p=commands[i],s=i?-1:1
    p.x=clamp(p.x+length*(layout.wide?dy:dx),R-W,W-R)
    p.y=s*clamp(s*(p.y+length*(layout.wide?-dx:dy)),R,H-R)
    return {x:p.x,y:p.y,held:p.held||keys.has(power)}
  }
  function restore({x,y}) {
    release()
    Object.assign(commands[0],{x,y})
  }
  return {reset,release,read,restore}
}

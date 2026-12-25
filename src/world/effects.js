import * as T from 'three'
import { flat, mesh, shadow, texture } from './mesh.js'
import { randomSource } from './paint.js'

const palette=[0xff5575,0xffab40,0xffec49,0x4bffa5,0x48d4ff,0xae76ff]

export function createTrail(scene) {
  const n=26, bands=6
  const geometry=new T.PlaneGeometry(1,1,bands,n)
  const tint=new T.BufferAttribute(new Float32Array((n+1)*(bands+1)*4),4)
  geometry.setAttribute('color',tint)
  const ribbon=mesh(scene,geometry,flat(0xffffff,{ transparent:true, vertexColors:true,depthWrite:false,side:T.DoubleSide }))
  ribbon.frustumCulled=false
  const col=new T.Color(), p=new T.Vector3()
  const position=geometry.attributes.position
  let look=-1
  return (start,tail,width,bend,opacity,rainbow,fire,special,time)=>{
    ribbon.visible=opacity>0
    if (!ribbon.visible) return
    ribbon.material.opacity=opacity
    // Only the ribbon's shape moves. Its colors and fade depend on these flags
    // alone, so repaint and upload them when a flag changes, not every frame.
    const next=(rainbow?1:0)|(fire?2:0)|(special?4:0)
    const repaint=next!==look
    look=next
    for(let i=0;i<=n;i++) {
      const t=i/n
      p.copy(start).lerp(tail,t)
      p.y+=bend*4*t*(1-t)
      for(let j=0;j<=bands;j++) {
        const index=i*(bands+1)+j
        const v=j/bands*2-1
        let radius=width*(1-t)
        if (fire) radius*=1.32+.4*Math.sin(t*26+v*8-time*26)
        // The trail has width in both screen axes for straight and diagonal shots.
        position.setXYZ(index,p.x+v*radius*(bend>0?0:Math.abs(tail.x-start.x)<.64?1:.58),p.y-v*radius,p.z)
        if (!repaint) continue
        const hue=rainbow?palette[Math.min(j,5)]:fire?
          (special?(Math.abs(v)<.5?0xf9f4ff:0xbc43ff):Math.abs(v)<.5?0xfff893:0xff4211):0xffe488
        col.setHex(hue)
        tint.setXYZW(index,col.r,col.g,col.b,(1-t)**(fire?.7:1.3))
      }
    }
    position.needsUpdate=true
    if (repaint) tint.needsUpdate=true
  }
}

function halo() {
  return texture(128,128,g=>{
    const p=g.createRadialGradient(64,64,3,64,64,64)
    p.addColorStop(0,'white')
    p.addColorStop(.34,'#ffffffa9')
    p.addColorStop(1,'#ffffff00')
    g.fillStyle=p
    g.fillRect(0,0,128,128)
  })
}
export function createFX(scene,ball) {
  const glow=new T.Sprite(new T.SpriteMaterial({map:halo(),transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  scene.add(glow)
  const extra=[0x97fcff,0xf3bcff].map(color=>{
    const b=mesh(scene,ball.geometry,flat(color))
    const pad=shadow(scene,.32,.32,0,.008,0,.5,0x101640)
    return {b,pad}
  })
  const ring=mesh(scene,new T.RingGeometry(.146,.17,42),flat(0xffdc3f,{depthTest:false,transparent:true}))
  ring.renderOrder=5
  const flames=Array.from({length:22},(_,i)=>
    mesh(scene,new T.OctahedronGeometry(.04),flat(i%3===0?0xff5e17:0xffdc44)))
  const rand=randomSource(471)
  const moving=Array.from({length:176},()=>[rand()*17-8.5,rand()*12,rand()*6-4,rand()])
  const lines=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(moving.length*6),3)
  lines.setAttribute('position',points)
  const rain=new T.LineSegments(lines,new T.LineBasicMaterial({transparent:true,opacity:.45,depthWrite:false}))
  rain.frustumCulled=false
  scene.add(rain)
  return (view,tail,time,fire,reduced,camera,arena)=>{
    extra.forEach(({b,pad},i)=>{
      const p=view?.extra[i]
      b.visible=pad.visible=!!p && ball.visible
      if (b.visible) {
        b.position.copy(p)
        pad.position.set(p.x,.008,p.z)
      }
    })
    ring.visible=!!view?.extra.length && ball.visible
    if (ring.visible) {
      ring.position.copy(ball.position)
      ring.quaternion.copy(camera.quaternion)
      ring.scale.setScalar(1.06+.08*Math.sin(time*14))
    }
    glow.visible=!!(fire || view?.sudden) && ball.visible
    if (glow.visible) {
      glow.position.copy(ball.position)
      glow.material.color.setHex(view?.super?0xdb65ff:view?.sudden?0x70fffb:0xff5d16)
      glow.scale.setScalar((view?.super?1.15:.78)+Math.sin(time*22)*.06)
    }
    flames.forEach((p,i)=>{
      p.visible=!!fire && ball.visible && !reduced
      if (!p.visible) return
      const u=(i*.618+time*3.9)%1
      p.position.copy(ball.position).lerp(tail,u*1.28)
      p.position.x+=Math.sin(i*11+time*9)*u*.136
      p.position.z+=Math.cos(i*9)*u*.115
      p.position.y+=Math.sin(i*4)*.095+u*.13
      p.scale.set(1,2.5,1).multiplyScalar((1-u)*1.2)
      p.material.color.setHex(view?.super?(i%2?0xffacff:0xb164ff):i%3?0xffc92a:0xff4a12)
    })
    rain.visible=!reduced && (arena===5 || arena===3)
    if (!rain.visible) return
    const wet=arena===5
    rain.material.color.setHex(wet?0x99efff:0xff9747)
    rain.material.opacity=wet?.35:.84
    moving.forEach(([x,y,z,v],i)=>{
      const h=((y+time*(wet?-7-v*4:1+v))%12+12)%12-3
      const a=x+(wet?h*.25:Math.sin(time+v*52)*.21)
      points.setXYZ(i*2,a,h,z)
      points.setXYZ(i*2+1,a+(wet?.058:.01),h+(wet?.232:.035),z)
    })
    points.needsUpdate=true
  }
}

import * as T from 'three'
import { createTrail, createFX } from './effects.js'
import { COURTS } from '../../shared/arcade.js'
import { makeTable } from './table.js'
import { flat, mesh, paddlePair, shadow, texture } from './mesh.js'
import { clamp, lerp, side, BALL, CONTACT, HALF_LENGTH, HALF_WIDTH, HIT_HEIGHT, AIM_WIDTH, AIM_DEPTH } from '../../shared/court.js'
import { PLAY_DISTANCE, playFrame } from './framing.js'
import { renderScale } from './resolution.js'

const v3 = (x,y,z) => new T.Vector3(x,y,z)
const ease = t => t*t*(3-2*t)
const circle = (group, r, width, color, y) => {
  const ring = mesh(group,new T.RingGeometry(r-width,r,48),flat(color),0,y,0)
  ring.rotation.x = -Math.PI / 2
  return ring
}

export function createCourt(canvas) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(42,1,.1,55)
  const playCamera = camera.clone()
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true, powerPreference:'high-performance'})
  renderer.setClearColor(0,0)
  let arena=0, gear=0,zoom=1,dirty=true
  const table = makeTable()
  const top=table.getObjectByName('playing-surface').material
  scene.add(table)
  const sunlight = new T.DirectionalLight(0xffce98,2.18)
  sunlight.position.set(4,6,-1)
  scene.add(sunlight, new T.HemisphereLight(0xffefff, 0xff9e9f, 1.8))
  const soft = new T.DirectionalLight(0x929bff,1.33)
  soft.position.set(-4,4,5)
  scene.add(soft)

  const bats=paddlePair()
  for(const {bat} of bats) scene.add(bat)
  const pads = bats.map(()=>shadow(scene,1.37,.75,0,.006,0,.47,0x090e4e))
  const ball = mesh(scene, new T.SphereGeometry(BALL,42,24),new T.ShaderMaterial({
    vertexShader: `varying vec3 n;
      void main(){n=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 n;
      void main(){
        vec3 N = normalize(n);
        float light = dot(N,normalize(vec3(-.36,.74,.61)));
        vec3 c = mix(vec3(.96,.29,.04), vec3(1.,.71,.07),smoothstep(-.7,.22,light));
        c = mix(c,vec3(1.,.97,.69), smoothstep(.05,.95,light));
        c += pow(max(light,0.),28.) * vec3(.12,.2,.27);
        gl_FragColor=vec4(mix(c,vec3(1.,.93,.54),pow(1.-max(N.z,0.),3.)),1.);
      }`
  }))
  const ballShadow = shadow(scene,.42,.42,0,.009,0,.75,0x0c114e)
  const trail = createTrail(scene)
  const fx=createFX(scene,ball)
  const target = new T.Group()
  scene.add(target)
  const outer = circle(target,.226,.055,0x22204c,.012)
  const inner = circle(target,.214,.031,0xffee55,.014)
  const dot = circle(target,.059,.059,0xfff7bc,.014)
  // Keep the marker legible even when aiming through the net or a paddle.
  target.children.forEach((part,i)=>{
    Object.assign(part.material,{transparent:true,depthTest:false,depthWrite:false})
    part.renderOrder=6+i
  })
  const cross = new T.Sprite(new T.SpriteMaterial({
    depthTest:false,depthWrite:false,map:texture(128,128,g=>{
      g.beginPath()
      g.arc(64,64,54,0,2*Math.PI)
      g.lineWidth=14
      g.strokeStyle='#27112f'
      g.stroke()
      g.fillStyle='#ff314a'
      g.fill()
      g.lineCap='round'
      g.lineWidth=15
      g.strokeStyle='#fff4d8'
      g.beginPath()
      g.moveTo(42,42); g.lineTo(86,86)
      g.moveTo(86,42); g.lineTo(42,86)
      g.stroke()
    })
  }))
  cross.renderOrder=9
  cross.scale.setScalar(.42)
  scene.add(cross)
  const ripple = circle(scene,.23,.025,0xfff4bf,.016)
  ripple.material.transparent = true
  const sparks = Array.from({length: 12}, () => {
    const spark = mesh(scene, new T.OctahedronGeometry(.025), flat(0xffe86b))
    spark.visible = false
    return spark
  })
  let burst = null, wave = null, frame = 0
  let w,h,compact,progress=0,active=false,ratio,framing,touch=false,shared=false
  let quality=renderScale(),scale=1
  const courtPlane = new T.Plane(v3(0,1,0),0)
  const ray = new T.Raycaster()
  const start = v3(), last = v3()
  function bufferSize(factor) {
    scale=factor
    renderer.setDrawingBufferSize(w,h,scale*Math.min(touch?1.65:2,devicePixelRatio,Math.sqrt((touch?1800000:3500000)/(w*h))))
  }
  function resize() {
    w = window.innerWidth
    h = window.innerHeight
    ratio = w/h
    compact = ratio < .965
    bufferSize(scale)
    dirty=true
    framePlay()
  }
  function framePlay() {
    framing=playFrame(w,h,touch,shared)
    // Aim against the settled playing view even during the menu fly-in.
    setCamera(1,1)
    playCamera.copy(camera)
    setCamera(ease(progress))
  }
  function setCamera(k,magnification=zoom) {
    const tilt = lerp(compact ? .46 : .382, framing.tilt, k)
    const az = lerp(.896,0,k)
    const d = lerp(11,PLAY_DISTANCE,k)
    const initial = compact ? Math.min(w*1.324,h*.91) : Math.min(w*.875, h*1.6)
    const f = lerp(initial, framing.focal,k)
    const x = lerp(compact?.49:.66, .5,k)
    const y = lerp(compact?.471:.558, framing.center,k)
    camera.aspect = ratio
    camera.fov = Math.atan(.5*h/f/magnification)*360/Math.PI
    camera.position.set(-Math.sin(az)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(az)*Math.cos(tilt)*d)
    camera.lookAt(0,0,0)
    camera.setViewOffset(w,h,w*(.5-x),h*(.5-y),w,h)
    camera.updateMatrixWorld()
  }
  function project({x,y,z}) {
    const p=v3(x,y,z).project(playCamera)
    return {x:(1+p.x)*w/2,y:(1-p.y)*h/2}
  }
  function aimAt(x,y) {
    const near = v3(0,0,0).project(playCamera)
    const far = v3(0,0,-AIM_DEPTH).project(playCamera)
    ray.setFromCamera(new T.Vector2(x/w*2-1,clamp(1-y/h*2,near.y,far.y)),playCamera)
    const at = ray.ray.intersectPlane(courtPlane,v3())
    return {x:clamp(at.x,-AIM_WIDTH,AIM_WIDTH),depth:clamp(-at.z,0,AIM_DEPTH)}
  }
  function hit(point,perfect) {
    burst = {at:v3(point.x,point.y,point.z), time:frame, perfect}
  }
  function draw(time, dt, view, reduced) {
    // The menu has only a gentle sway. Leave the full frame rate for play.
    if (!active && !progress && !dirty && (reduced || time-frame<.032)) return
    const factor=active ? quality(dt):1
    if (factor!==scale) bufferSize(factor)
    dirty=false
    frame = time
    const before = progress
    progress = clamp(progress + (active ? 1 : -1) * (reduced ? 1 : dt*1.83),0,1)
    const k = ease(progress)
    const nextZoom=view?.replay && !reduced ? 1+.103*Math.sin(view.replay*Math.PI) : 1
    if (progress!==before || zoom!==nextZoom) {
      zoom=nextZoom
      setCamera(k)
    }
    const dim=!!view?.sudden
    top.color.setHex(dim ? 0x6455a1 : [0xffffff,0xffbbf6,0x99fff3,0xf297cc,0xc9b4ff,0x95ddd9][arena])
    const t = reduced ? 0 : time
    const sway = Math.sin(t*1.9)
    const menuBat = [v3(-.55,1.17 + sway*.048,2.74),v3(-.18,.86 - sway*.05,-2.92)]
    const menuRot = [[-.23,-.29,.73],[-.18,-1.34,-.92]]
    const pose = view?.pose
    for (const i of [0,1]) {
      const gilded=!!((view?.gear[i] ?? (i===0 ? gear : 0))&1)
      const {bat,setGold}=bats[i]
      setGold(gilded)
      const [rx,ry,rz] = menuRot[i]
      const p = pose?.[i] ?? {x:0,swing:0,power:0}
      const u = p.swing, a = p.power
      const depth=p.z ?? CONTACT
      // On a deep drive the paddle has already stepped back. Keep the
      // windup clear of the thumb while preserving the point of contact.
      const windup=touch ? clamp(1-(depth-CONTACT),.12,1):1
      const z = (depth + (.19 + .23*a - u*.41)*windup) * side(i)
      const reach=.18 + a*.32 - u*.2
      const px = p.x + reach*(touch ? clamp((HALF_WIDTH-p.x)/.58,0,1):1)
      bat.position.copy(menuBat[i]).lerp(v3(px,HIT_HEIGHT + u*.16 - a*.07,z),k)
      bat.rotation.set(lerp(rx,-.17 + a*.44-u*.64,k),
        lerp(ry + .038*sway, .17+.69*a-.86*u,k),lerp(rz,.86+.42*a-.57*u,k), 'YXZ')
      bat.scale.setScalar(lerp(i===0 ? 1.42 : 1.26, .92*(view?.size ?? 1), k))
      pads[i].position.set(clamp(bat.position.x,-1.56,1.56),.007,
        clamp(bat.position.z,-3.065,3.065))
      pads[i].scale.setScalar(lerp(1,.72*(view?.size ?? 1),k))
    }
    ball.position.set(-.98,1.89+.075*Math.sin(t*2.35),.34)
    if (view) ball.position.lerp(view.ball,k)
    ball.scale.setScalar(lerp(1.58,1,k))
    ball.visible = !view?.hideBall
    ballShadow.visible = ball.visible && Math.abs(ball.position.z)<=HALF_LENGTH && Math.abs(ball.position.x)<=HALF_WIDTH
    ballShadow.position.set(ball.position.x,.008,ball.position.z)
    ballShadow.scale.setScalar(.48 + .37*ball.position.y)
    ballShadow.material.opacity = .83 - ball.position.y*.2
    if (!view || !before || last.distanceTo(ball.position)>1.25) last.copy(ball.position)
    const equipment=view?.hitter ?? gear
    const fire=!!(view?.perfect || (equipment&2))
    const rainbow=!!(equipment&4)
    if (view) last.lerp(ball.position,1-Math.exp(-dt*(fire||rainbow?5:7.4)))
    start.copy(ball.position).add(v3(.22,-.84,1.57)).lerp(last,k)
    trail(ball.position,start,lerp(.129,fire||rainbow?.136:.079,k),.145*(1-k),
      ball.visible ? lerp(.84,view?.moving?.85:0,k) : 0,rainbow,fire,view?.super,t)
    fx(view,start,t,fire,reduced||scale<.6,camera,arena)
    cross.visible=!!view?.target?.fault && k>.85
    if (cross.visible) cross.position.set(view.target.x,.015,view.target.z)
    target.visible = !!view?.target && !cross.visible && k>.85
    if (target.visible) {
      const {x,z} = view.target
      target.position.set(x,0,z)
      inner.material.color.setHex(view.overcharge ? 0xff9337 : z < 0 ? 0xffec5c : 0x71fffa)
      outer.scale.setScalar(1+ .04*sway)
      dot.scale.setScalar(1 + .13*sway)
    }
    if (wave && frame - wave.time > .32) wave = null
    ripple.visible = !!wave && !reduced
    if (ripple.visible) {
      const age = (frame-wave.time)/.32
      ripple.position.set(wave.x,.017,wave.z)
      ripple.material.opacity = 1-age
      ripple.scale.setScalar(.4 + age*1.4)
    }
    if (burst && frame-burst.time > .33) burst=null
    sparks.forEach((spark,i)=>{
      spark.visible = !!burst && !reduced && i<sparks.length*scale
      if (!spark.visible) return
      const phase = (frame-burst.time)/.33, arc = i * 2.4
      spark.position.copy(burst.at).addScaledVector(v3(Math.cos(arc),Math.sin(arc),.45-Math.abs(Math.sin(arc*3))),
        (.14 + .63*phase) * (burst.perfect ? 1.2 : .77))
      spark.rotation.z = arc
      spark.scale.set(3,1,1).multiplyScalar(1-phase)
      spark.material.color.setHex(i%3 === 0 ? 0xffffff : 0xffd444)
    })
    renderer.render(scene,camera)
  }
  resize()
  return { draw, aimAt, hit,resize,project,
    customize(id,items) {
      gear=items
      dirty=true
      canvas.setAttribute('aria-label','3D ping pong at '+COURTS[id])
      arena=id
    },
    playing(value,isTouch=false,local=false) {
      active=value
      if (!active) quality=renderScale()
      wave=burst=null
      if(touch!==isTouch) {touch=isTouch;bufferSize(scale)}
      shared=local
      framePlay()
    },
    useTouch() {
      if (touch) return
      touch=true
      bufferSize(scale)
      framePlay()
    },
    bounce(x,z){ wave = {x,z,time:frame} }
  }
}

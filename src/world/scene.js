import * as T from 'three'
import { paintLandscape } from './landscape.js'
import { makeTable } from './table.js'
import { flat, mesh, paddle, shadow } from './mesh.js'
import { clamp, lerp, side, BALL, LIMIT } from '../../shared/court.js'

const v3 = (x,y,z) => new T.Vector3(x,y,z)
const ease = t => t*t*(3-2*t)
const circle = (group, r, width, color, y) => {
  const ring = mesh(group,new T.RingGeometry(r-width,r,48),flat(color),0,y,0)
  ring.rotation.x = -Math.PI / 2
  return ring
}

function createTrail(scene) {
  const n = 22
  const geometry = new T.PlaneGeometry(1,1,1,n)
  const color = []
  for (let i=0; i<=n; i++) {
    for (let j=0; j<2; j++) color.push(1,1,1,(1-i/n)**1.3)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(color,4))
  const ribbon = mesh(scene, geometry, flat(0xffe488, { transparent:true, vertexColors:true, depthWrite:false, side:T.DoubleSide }))
  ribbon.frustumCulled = false
  return (start, tail, width, bend, opacity) => {
    ribbon.material.opacity = opacity
    const position = geometry.attributes.position
    for (let i = 0; i<=n; i++) {
      const t = i/n
      const a = start.clone().lerp(tail,t)
      a.y += bend * 4*t*(1-t)
      const radius = width * (1-t)
      position.setXYZ(i*2, a.x, a.y+radius, a.z)
      position.setXYZ(i*2+1, a.x, a.y-radius, a.z)
    }
    position.needsUpdate = true
  }
}

export function createCourt(canvas, background) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(42,1,.1,55)
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true, powerPreference:'high-performance'})
  renderer.setClearColor(0,0)
  const table = makeTable()
  scene.add(table)
  const sunlight = new T.DirectionalLight(0xffce98,2.18)
  sunlight.position.set(4,6,-1)
  scene.add(sunlight, new T.HemisphereLight(0xffefff, 0xff9e9f, 1.8))
  const soft = new T.DirectionalLight(0x929bff,1.33)
  soft.position.set(-4,4,5)
  scene.add(soft)

  const bats = [paddle(true),paddle(false)]
  scene.add(...bats)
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
  const target = new T.Group()
  scene.add(target)
  const outer = circle(target,.226,.055,0x22204c,.012)
  const inner = circle(target,.214,.031,0xffee55,.014)
  const dot = circle(target,.059,.059,0xfff7bc,.014)
  const ripple = circle(scene,.23,.025,0xfff4bf,.016)
  ripple.material.transparent = true
  const sparks = Array.from({length: 12}, () => {
    const spark = mesh(scene, new T.OctahedronGeometry(.025), flat(0xffe86b))
    spark.visible = false
    return spark
  })
  let burst = null, wave = null, frame = 0
  let w,h,compact,progress=0,active=false,ratio
  const courtPlane = new T.Plane(v3(0,1,0),0)
  const ray = new T.Raycaster()
  const start = v3(), last = v3()
  function resize() {
    w = window.innerWidth
    h = window.innerHeight
    ratio = w/h
    compact = ratio < .965
    renderer.setPixelRatio(Math.min(2,devicePixelRatio, Math.sqrt(3500000/(w*h))))
    renderer.setSize(w,h,false)
    paintLandscape(background,w,h,compact)
    setCamera(ease(progress))
  }
  function setCamera(k) {
    const tilt = lerp(compact ? .46 : .382, compact ? .74 : .56, k)
    const az = lerp(.896,0,k)
    const d = lerp(11,8.8,k)
    const initial = compact ? Math.min(w*1.324,h*.91) : Math.min(w*.875, h*1.6)
    const f = lerp(initial, Math.min(h*(compact?1.12:1.34),w * (compact?1.52:1.44)),k)
    const x = lerp(compact?.49:.66, .5,k)
    const y = lerp(compact?.471:.558, compact?.479:.473,k)
    camera.aspect = ratio
    camera.fov = Math.atan(.5*h/f)*360/Math.PI
    camera.position.set(-Math.sin(az)*Math.cos(tilt)*d,Math.sin(tilt)*d,Math.cos(az)*Math.cos(tilt)*d)
    camera.lookAt(0,0,0)
    camera.setViewOffset(w,h,w*(.5-x),h*(.5-y),w,h)
    camera.updateMatrixWorld()
  }
  function aimAt(x,y) {
    // Constrain the cursor to the far half, even when it is over the horizon.
    const near = v3(0,0,-1).project(camera)
    const far = v3(0,0,-2.34).project(camera)
    ray.setFromCamera(new T.Vector2(x/w*2-1,clamp(1-y/h*2,near.y,far.y)),camera)
    const at = ray.ray.intersectPlane(courtPlane,v3())
    return { x:clamp(at.x,-LIMIT,LIMIT), depth:clamp(-at.z,1,2.34) }
  }
  function hit(point,perfect) {
    burst = {at:v3(point.x,point.y,point.z), time:frame, perfect}
  }
  function draw(time, dt, view, reduced) {
    frame = time
    const before = progress
    progress = clamp(progress + (active ? 1 : -1) * (reduced ? 1 : dt*1.83),0,1)
    const k = ease(progress)
    if (progress !== before) setCamera(k)
    const t = reduced ? 0 : time
    const sway = Math.sin(t*1.9)
    const menuBat = [v3(-.55,1.17 + sway*.048,2.74),v3(-.18,.86 - sway*.05,-2.92)]
    const menuRot = [[-.23,-.29,.73],[-.18,-1.34,-.92]]
    const pose = view?.pose
    for (const [i,bat] of bats.entries()) {
      const [rx,ry,rz] = menuRot[i]
      const p = pose?.[i] ?? {x:0,swing:0,power:0}
      const u = p.swing, a = p.power
      const z = (3.25 + .23*a - u*.41) * side(i)
      const px = p.x + .18 + a*.32 - u*.2
      bat.position.copy(menuBat[i]).lerp(v3(px,.54 + u*.16 - a*.07,z),k)
      bat.rotation.set(lerp(rx,-.17 + a*.44-u*.64,k),
        lerp(ry + .038*sway, .17+.69*a-.86*u,k),lerp(rz,.86+.42*a-.57*u,k), 'YXZ')
      bat.scale.setScalar(lerp(i===0 ? 1.42 : 1.26, .92, k))
      pads[i].position.set(clamp(bat.position.x,-1.56,1.56),.007,
        clamp(bat.position.z,-3.065,3.065))
      pads[i].scale.setScalar(lerp(1,.72,k))
    }
    ball.position.set(-.98,1.89+.075*Math.sin(t*2.35),.34)
    if (view) ball.position.lerp(view.ball,k)
    ball.scale.setScalar(lerp(1.58,1,k))
    ball.visible = !view?.hideBall
    ballShadow.visible = ball.visible && Math.abs(ball.position.z) < 3.36
    ballShadow.position.set(ball.position.x,.008,ball.position.z)
    ballShadow.scale.setScalar(.48 + .37*ball.position.y)
    ballShadow.material.opacity = .83 - ball.position.y*.2
    if (!view || !before || last.distanceTo(ball.position)>1.25) last.copy(ball.position)
    if (view) last.lerp(ball.position,1-Math.exp(-dt*7.4))
    start.copy(ball.position).add(v3(.22,-.84,1.57)).lerp(last,k)
    trail(ball.position,start,lerp(.129,.079,k),.145*(1-k), ball.visible ? lerp(.84,view?.moving ? .7 : 0,k) : 0)
    target.visible = !!view?.target && k>.85
    if (target.visible) {
      const {x,z} = view.target
      target.position.set(x,0,z)
      inner.material.color.setHex(z < 0 ? 0xffec5c : 0x71fffa)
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
      spark.visible = !!burst && !reduced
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
  window.addEventListener('resize',resize)
  return { draw, aimAt, hit,
    playing(value) { active = value; wave = burst = null },
    bounce(x,z){ wave = {x,z,time:frame} }
  }
}

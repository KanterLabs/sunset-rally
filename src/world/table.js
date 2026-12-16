import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HALF_LENGTH as L, HALF_WIDTH as W, FLOOR, NET_TOP } from '../../shared/court.js'
import { mesh, box, texture, surface, flat, lit, shadow } from './mesh.js'
import { gradient, glow, poly } from './paint.js'

function paintTable(g, w, h) {
  g.fillStyle = gradient(g, h, 0, [[0,'#1940c4'],[.36,'#145ed7'],[.61,'#1377e6'],[1,'#349eef']])
  g.fillRect(0,0,w,h)
  glow(g, w, h * .52, w * .63, '#79fafa8a')
  glow(g, 0, h, w * 1.1, '#32159075')
  glow(g, w * .72, 0, w * .8, '#fde3ff55')
  g.fillStyle = '#f6fcff'
  g.fillRect(0,0,14,h)
  g.fillRect(w - 14,0,14,h)
  g.fillRect(0,0,w,16)
  g.fillRect(0,h - 16,w,16)
  g.fillRect(w/2 - 3,0,6,h)
  // The net throws a soft diagonal shadow toward the front edge.
  const shade = g.createLinearGradient(w, h*.5, 0, h*.56)
  shade.addColorStop(0, '#0916545e')
  shade.addColorStop(1, '#0c19635c')
  poly(g, [0,h*.5,w,h*.5,w*.88,h*.553,0,h*.553], shade)
  g.fillStyle = '#11237060'
  g.fillRect(0,h*.5 - 2,w,5)
  g.fillRect(0,h*.552,w*.88,4)
  g.fillStyle = '#16225477'
  for (const x of [0,w]) g.fillRect(x - 22, h*.478,46,h*.044)
}

function makeNet(parent, frame) {
  const width = W * 2 + .35, height = NET_TOP-.03
  const map = texture(1024,100, (g,w,h) => {
    g.fillStyle = '#141a40'
    for (let i = 0; i < w; i+=9) g.fillRect(i,0,2.1,h)
    for (let i = 0; i < h; i+=10) g.fillRect(0,i,w,2.3)
  })
  const material = flat(0xffffff, { map, side: T.DoubleSide, transparent: true, depthWrite: false })
  mesh(parent, new T.PlaneGeometry(width,height), material,0,height/2 + .018,0)
  box(parent, flat(0xfffbef), width, .032, .029, 0, height + .014, 0)
  box(parent, frame, width, .014, .014, 0, .021,0)
  const rim = lit(0x9fa8ea)
  for (const d of [-1,1]) {
    const x = (W + .154) * d
    box(parent,frame,.343,.102,.166, x - d*.084,-.055,0)
    box(parent,frame,.076,.536,.076,x,.151,0)
    box(parent,rim,.084,.042,.084,x,.39,0)
    box(parent,frame,.112,.09,.195,x,-.056,0)
    box(parent,rim,.047,.069,.047, x,-.14,0)
    box(parent,frame,.104,.032,.085,x,-.176,0)
    box(parent,flat(0x7183c8),.018,.38,.081,x - .033*d,.19,0)
  }
}

function undercarriage(parent, metal, rubber) {
  const foot = lit(0x565981)
  shadow(parent,6.2,9.5, -.63,FLOOR,.52,.59)
  const shade = texture(512, 800, g => {
    g.filter = 'blur(7px)'
    g.fillStyle = '#ffffff'
    g.fillRect(44,54,424,694)
  },.5)
  surface(parent,flat(0x331535, {map:shade, transparent:true, opacity:.52, depthWrite: false}),
    4.52,7.45,-.63,FLOOR+.001,.78)
  for (const d of [-1,1]) {
    const z = d * 2.48
    box(parent,metal,3.48,.14,.14,0,-.26,z)
    box(parent,metal,3.08,.112,.115,0,-1.04,z)
    for (const x of [1.49, -1.49]) {
      shadow(parent,.71,.68,x,FLOOR + .002,z,.85)
      box(parent,metal,.152,1.12,.156,x,-.757,z)
      box(parent,foot,.167,.14,.168,x,-1.27,z)
      box(parent,rubber,.135,.14,.127,x,-1.351,z)
      const wheel = mesh(parent, new T.CylinderGeometry(.118,.118,.15,18),rubber,x,-1.431,z)
      wheel.rotation.z = Math.PI / 2
      const hub = mesh(parent, new T.CylinderGeometry(.069,.069,.156,18),foot,x,-1.431,z)
      hub.rotation.z = Math.PI / 2
      const brace = box(parent,metal,.089,.096,1.85,x,-.641,z - d*.834)
      brace.rotation.x = d * .486
      box(parent,foot,.174,.156,.19,x,-1.037,z)
    }
  }
}

// These parts never move independently. Batch the legs, wheels, bolts and
// frame by material while preserving draw order for transparent surfaces.
function batchTable(parent) {
  const groups=new Map()
  for (const part of parent.children) {
    if (part.material.transparent) continue
    if (!groups.has(part.material)) groups.set(part.material,[])
    groups.get(part.material).push(part)
  }
  for (const [material,parts] of groups) {
    if (parts.length<2) continue
    const geometry=mergeGeometries(parts.map(part=>{
      part.updateMatrix()
      return part.geometry.applyMatrix4(part.matrix)
    }))
    parent.remove(...parts)
    mesh(parent,geometry,material)
  }
}

export function makeTable() {
  const parent = new T.Group()
  const frame = lit(0x1a1d44)
  const rubber = lit(0x120e27)
  const beam = lit(0x252550)
  const edge = lit(0x1f3eb3)
  const map = texture(1024,1800,paintTable,Math.min(innerWidth,innerHeight)*devicePixelRatio<960?.5:1)
  const top=surface(parent,flat(0xffffff,{ map }),2*W,2*L,0,0,0)
  top.name="playing-surface"
  box(parent,edge,W*2,.074,L*2,0,-.039,0)
  box(parent,flat(0xf4f4ff),W*2.003,.016,L*2.003,0,-.012,0)
  box(parent,frame,W*2 - .055,.141,L*2 - .055,0,-.141,0)
  box(parent,rubber,W*2 - .045,.029,L*2 - .045,0,-.218,0)
  const logo = texture(424,72, (g,w,h) => {
    g.fillStyle = '#fcf6f1'
    g.font = 'italic 900 68px sans-serif'
    g.fillText('RALLY',111,61)
    for (let j = 0; j < 3; j++) {
      let x = j * 30
      poly(g,[x,60,x+25,12,x+44,12,x+19,60], j === 0 ? '#ff7150' : '#fcf6f1')
    }
  })
  const brand = flat(0xffffff,{ map:logo, transparent:true })
  const bolt = lit(0xaeadd1)
  for (let d of [-1,1]) {
    for (let e of [-1,1]) {
      box(parent,frame,.134,.173,.128,(W-.052)*d,-.118,(L-.052)*e)
      box(parent,edge,.144,.039,.138,(W-.052)*d,-.054,(L-.052)*e)
      for (const z of [L-.27,.24]) {
        mesh(parent, new T.SphereGeometry(.023,8,6),bolt,d*(W-.032),-.142,e*z)
      }
    }
    const decal = mesh(parent,new T.PlaneGeometry(.55,.092),brand,d*(W-.026),-.142,2.46)
    decal.rotation.y = d * Math.PI / 2
    box(parent,beam,.09,.089,L*2 - .2,d * 1.59,-.249,0)
  }
  makeNet(parent, frame)
  undercarriage(parent, beam, rubber)
  batchTable(parent)
  return parent
}

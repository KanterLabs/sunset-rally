import * as T from 'three'
import { gradient, oval } from './paint.js'

export const flat = (color, options) => new T.MeshBasicMaterial({ color, ...options })
export const lit = (color, options) => new T.MeshPhongMaterial({ color, shininess: 20, specular: 0x2a1625, ...options })

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material)
  parent.add(object)
  object.position.set(x,y,z)
  return object
}

export function box(parent, material, w,h,d, x,y,z) {
  return mesh(parent, new T.BoxGeometry(w,h,d), material, x,y,z)
}

export function texture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w,h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function surface(parent, material, w,d,x,y,z) {
  const plane = mesh(parent, new T.PlaneGeometry(w,d), material, x,y,z)
  plane.rotation.x = -Math.PI / 2
  return plane
}

let shadowMap
export function shadow(parent, w, d, x,y,z, alpha = .57, tint = 0x210e31) {
  shadowMap ??= texture(128, 128, g => {
    let paint = g.createRadialGradient(64,64,0,64,64,64)
    for (const [at, a] of [[0,1],[.54,.84],[.8,.48],[1,0]]) paint.addColorStop(at,'rgba(255,255,255,' + a + ')')
    g.fillStyle = paint
    g.fillRect(0,0,128,128)
  })
  const material = flat(tint, { map: shadowMap, opacity: alpha, depthWrite: false, transparent: true })
  return surface(parent, material, w,d,x,y,z)
}

function grip(g, w, h, red) {
  g.fillStyle = gradient(g,0,h, [[0,'#ffdd9f'],[.6,'#ec995b'],[1,'#ffc688']])
  g.fillRect(0,0,w,h)
  for (let j = 0; j < w; j += 6) {
    g.fillStyle = j % 4 ? '#9c472d35' : '#fffac746'
    g.fillRect(j, 0, 2, h)
  }
  g.fillStyle = '#352340'
  g.fillRect(w*.22, 0, w*.56, h)
  g.fillStyle = red ? '#f94739' : '#4076fc'
  g.fillRect(w*.42,0,w*.16,h)
  oval(g, w*.5,h*.83, w*.23,w*.23,'#261c33')
  oval(g, w*.5,h*.83, w*.16,w*.16,'#ffd474')
}

function batFace() {
  const shape = new T.Shape()
  shape.moveTo(0, .49)
  shape.bezierCurveTo(.315,.49,.436,.237,.436,.024)
  shape.bezierCurveTo(.436,-.224,.25,-.37,.116,-.47)
  shape.lineTo(-.116,-.47)
  shape.bezierCurveTo(-.25,-.37,-.436,-.224,-.436,.024)
  shape.bezierCurveTo(-.436,.237,-.315,.49,0,.49)
  return shape
}

export function paddle(red,gold=false) {
  const bat = new T.Group()
  const shape = batFace()
  const veneer = lit(0xf8b677)
  const edge = lit(0x241c38)
  const rubber = lit(gold ? 0xffcc43 : red ? 0xf51635 : 0x241b44, { specular: 0x1c0b15 })
  function layer(depth, z, bevel, front, sides) {
    const geometry = new T.ExtrudeGeometry(shape, {
      depth, steps: 1, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 28
    })
    mesh(bat, geometry, [front, sides], 0,0,z)
  }
  layer(.058, -.029, .009, veneer, veneer)
  layer(.01, -.005, .01, edge, edge)
  layer(.027, .041, .009, rubber, gold ? lit(0xff9c24) : red ? lit(0xfb3343) : edge)
  layer(.024, -.068, .009, edge, edge)
  const face = texture(512,512, (g,w,h) => {
    g.fillStyle = gradient(g, 0,h, gold ?
      [[0,'#ffd02d'],[.26,'#fffda5'],[.37,'#ffca32'],[.68,'#d06809'],[.89,'#ffde50'],[1,'#fa9213']] : red ?
      [[0,'#ff5842'],[.42,'#ff2335'],[1,'#be0034']] :
      [[0,'#51418d'],[.52,'#27204e'],[1,'#100e28']])
    g.fillRect(0,0,w,h)
    for (let x = 0; x < w; x += 6) {
      for (let y = 0; y < h; y += 6) {
        g.fillStyle = '#17082c24'
        g.fillRect(x,y,3,3)
      }
    }
    g.fillStyle = '#ffffff86'
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.moveTo(w/2 - 26 + 18*i, h*.8)
      g.lineTo(w/2 - 14 + 18*i, h*.8)
      g.lineTo(w/2 - 5 + 18*i, h*.774)
      g.lineTo(w/2 - 17 + 18*i, h*.774)
      g.fill()
    }
  })
  const inset = new T.ShapeGeometry(shape, 24)
  const uv = inset.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + .5, uv.getY(i) + .5)
  mesh(bat, inset, flat(0xffffff, { map: face }), 0,0,.078)
  const handle = new T.Shape()
  handle.moveTo(0,-.302)
  handle.lineTo(.103,-.397)
  handle.quadraticCurveTo(.07,-.68,.115,-.902)
  handle.lineTo(-.115,-.902)
  handle.quadraticCurveTo(-.07,-.68,-.103,-.397)
  handle.closePath()
  const wood = new T.ExtrudeGeometry(handle, {depth: .166, bevelSize:.013, bevelThickness:.014, bevelSegments: 3})
  const hUv = wood.attributes.uv
  for (let i = 0; i < hUv.count; i++) hUv.setXY(i, .5 + hUv.getX(i) * 4.1, (hUv.getY(i) + .92) / .637)
  const grain = texture(128, 320, (g,w,h) => grip(g,w,h,red))
  mesh(bat, wood, [flat(0xffffff, { map: grain }), veneer], 0, 0, -.083)
  box(bat, edge, .221,.024,.199, 0,-.887,0)
  return bat
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Scene, Vector3 } from 'three'
import { createTrail } from '../src/world/effects.js'

const looks=[0,1,2,3,4,5,6,7].map(n=>[!!(n&1),!!(n&2),!!(n&4)])
function ribbon() {
  const scene=new Scene()
  const update=createTrail(scene)
  const {position,color}=scene.children[0].geometry.attributes
  return {
    position,color,
    draw(look,step=0,opacity=.85) {
      update(new Vector3(.4-step*.1,.8,-1.2+step*.2),new Vector3(-.3,.6,.9),.079,.02,opacity,...look,step/60)
    }
  }
}
// A new ribbon has nothing cached, so its first draw is always a full rebuild.
function matchesRebuild(live,look,step) {
  const fresh=ribbon()
  fresh.draw(look,step)
  assert.deepEqual(live.position.array,fresh.position.array)
  assert.deepEqual(live.color.array,fresh.color.array)
}

test('steady trail frames move the ribbon without repainting its colors',()=>{
  for (const look of looks) {
    const trail=ribbon()
    trail.draw(look)
    const painted=trail.color.version, moved=trail.position.version
    for (let step=1;step<=60;step++) {
      trail.draw(look,step)
      matchesRebuild(trail,look,step)
    }
    assert.equal(trail.position.version,moved+60)
    assert.equal(trail.color.version,painted)
  }
})

test('every change of trail look matches a full rebuild, even across hidden frames',()=>{
  for (const before of looks) for (const after of looks) for (const hidden of [false,true]) {
    const trail=ribbon()
    trail.draw(before)
    if (hidden) {
      const versions=[trail.position.version,trail.color.version]
      trail.draw(after,1,0)
      assert.deepEqual([trail.position.version,trail.color.version],versions)
    }
    trail.draw(after,2)
    matchesRebuild(trail,after,2)
  }
})

test('trail colors and fade keep their exact values',()=>{
  const warm=Array(7).fill(0xffe488)
  const fire=[0xff4211,0xff4211,0xfff893,0xfff893,0xfff893,0xff4211,0xff4211]
  const nova=[0xbc43ff,0xbc43ff,0xf9f4ff,0xf9f4ff,0xf9f4ff,0xbc43ff,0xbc43ff]
  const rainbow=[0xff5575,0xffab40,0xffec49,0x4bffa5,0x48d4ff,0xae76ff,0xae76ff]
  for (const [look,hues,power] of [
    [[false,false,undefined],warm,1.3],[[false,true,false],fire,.7],[[false,true,true],nova,.7],
    [[true,false,false],rainbow,1.3],[[true,true,true],rainbow,.7],
  ]) {
    const trail=ribbon()
    trail.draw(look)
    hues.forEach((hex,band)=>{
      const {r,g,b}=new Color(hex)
      for (const [row,alpha] of [[0,1],[13,.5**power],[26,0]]) {
        const at=(row*7+band)*4
        assert.deepEqual([...trail.color.array.slice(at,at+4)],[r,g,b,alpha].map(Math.fround))
      }
    })
  }
})

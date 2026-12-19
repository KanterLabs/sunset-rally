// Drive the real touch controls. Advance only the offline match clock so that
// a slow software renderer still exercises precise early and perfect releases.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const local=process.env.TARGET?null:await preview({preview:{host:'127.0.0.1',port:0}})
const url=process.env.TARGET||local.resolvedUrls.local[0]+'ping-pong/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[]
try {
  for (const [width,height,reduce] of [[390,844,false],[844,390,true]]) {
    const p=await browser.newPage({
      viewport:{width,height},hasTouch:true,isMobile:true,
      reducedMotion:reduce?'reduce':'no-preference'
    })
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(15000)
    await p.addInitScript(()=>{
      window.gameMs=10000
      Object.defineProperty(performance,'now',{value:()=>window.gameMs})
    })
    const advance=ms=>p.evaluate(dt=>new Promise(resolve=>{
      window.gameMs+=dt
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))
    }),ms)
    const cdp=await p.context().newCDPSession(p)
    const finger=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[{x,y}]
    })
    const lift=()=>finger('touchEnd')
    const ring=p.locator('#timing')
    const thumb=p.locator('#thumb')
    await p.goto(url)
    await p.locator('[data-act=multi]').tap()
    await p.locator('[data-act=local]').tap()
    await thumb.waitFor()
    for (let i=0;i<7;i++) await advance(90)
    const box=await thumb.boundingBox()
    const rest=box.y+box.height/2
    assert(rest>height*.73)
    assert(await ring.isHidden())
    await finger('touchStart',width/2,rest)
    await advance(780)
    assert(await thumb.isHidden())
    assert(await p.locator('#power.full').isVisible())
    await lift()
    await advance(550)
    const far=await ring.boundingBox()
    assert(far && far.y>height-rest+25 && far.y<height/2)
    assert.equal(await ring.locator('i').isHidden(),reduce)
    assert.equal(await ring.getAttribute('data-grade'),'early')
    // Send the ball back to the near player's deep right corner.
    assert.equal(await p.evaluate(([x,y])=>document.elementFromPoint(x,y).id,[width*.876,height-rest]),'court')
    await finger('touchStart',width*.876,height-rest)
    await finger('touchMove',width*.876,height-rest+height*.076)
    await advance(355)
    assert.equal(await ring.getAttribute('data-grade'),'good')
    assert(await p.locator('#guidance.now').isVisible())
    await lift()
    await advance(110)
    assert.match(await p.locator('#feedback').innerText(),/P2 · 85 ms early/)
    await advance(770)
    await finger('touchStart',width/2,rest)
    await advance(395)
    for (let i=0;i<9 && await ring.getAttribute('data-grade')!=='perfect';i++) await advance(20)
    const near=await ring.boundingBox()
    assert(near && near.y>height/2 && near.y+near.height<rest-22)
    assert(near.x>width/2 && near.x+near.width<=width)
    assert.equal(await ring.getAttribute('data-grade'),'perfect')
    await lift()
    await advance(100)
    assert.match(await p.locator('#feedback').innerText(),/Perfect!/i)
    assert.match(await p.locator('#rally').innerText(),/Rally\s+3/i)
    console.log(width+'×'+height+' passed both thumb positions, deep corner placement, early and perfect returns')
    await p.close()
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await local?.close()
}

// Run against a production bundle. Hold the real Three.js response so a
// fast cache can't hide a regression in the menu or early Play handling.
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const local=process.env.TARGET?null:await preview({preview:{host:'127.0.0.1',port:0}})
const target=process.env.TARGET||local.resolvedUrls.local[0]+'ping-pong/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[]
const click=(p,action)=>p.locator('[data-act="'+action+'"]:visible').first().click()
const see=(p,selector,hasText)=>p.locator(selector).filter({hasText}).first().waitFor()
try {
  const p=await browser.newPage({viewport:{width:1024,height:640},reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(15000)
  const gate=Promise.withResolvers()
  let downloads=0
  await p.route('**/assets/three-*.js',async route=>{
    downloads++
    await gate.promise
    await route.continue()
  })
  await p.goto(target,{waitUntil:'commit'})
  await p.locator('#help svg').waitFor()
  await click(p,'settings')
  await see(p,'dialog','CPU difficulty')
  await click(p,'back')
  await click(p,'next')
  await see(p,'#venue','Tokyo Rooftop')
  await click(p,'cpu')
  await see(p,'dialog','Loading court')
  await p.keyboard.press('Escape')
  await click(p,'cpu')
  await see(p,'dialog','Loading court')
  assert.equal(downloads,1)
  assert(await p.locator('#match').isHidden())
  gate.resolve()
  await see(p,'#guidance','Mouse to aim')
  assert.match(await p.locator('#court').getAttribute('aria-label'),/Tokyo Rooftop/)
  assert.equal(downloads,1)
  await p.keyboard.press('Space',{delay:110})
  await see(p,'#guidance','CPU to return')
  console.log('Menu, court change, cancelled and queued Play, one renderer download and CPU serve passed')

  await p.unrouteAll({behavior:'wait'})
  await p.reload()
  await see(p,'#venue','Tokyo Rooftop')
  await p.waitForFunction(()=>document.querySelector('#court').width===innerWidth*devicePixelRatio)
  await p.setViewportSize({width:390,height:844})
  await p.waitForFunction(()=>document.querySelector('#court').height===innerHeight*devicePixelRatio)
  await click(p,'cpu')
  await see(p,'#guidance','Mouse to aim')
  await p.mouse.move(195,341)
  await p.keyboard.press('Space',{delay:110})
  await see(p,'#guidance','CPU to return')
  console.log('Saved court, portrait resize and aim passed')

  await p.reload()
  await click(p,'multi')
  await click(p,'create')
  const code=(await p.locator('.code').textContent()).trim()
  assert.match(code,/^[A-Z2-9]{6}$/)
  const guest=await browser.newPage({reducedMotion:'reduce'})
  guest.on('pageerror',e=>errors.push(e.message))
  guest.setDefaultTimeout(15000)
  await guest.route('**/assets/three-*.js',route=>route.abort())
  await guest.goto(new URL('#'+code,target).href)
  await see(guest,'dialog','Court unavailable')
  assert.equal(new URL(guest.url()).hash,'#'+code)
  await guest.unrouteAll({behavior:'wait'})
  await click(guest,'reload')
  await Promise.all([p,guest].map(client=>client.locator('#match').waitFor()))
  assert.equal(new URL(guest.url()).hash,'')
  assert.deepEqual(errors,[])
  console.log('Room invite survived a failed renderer download and joined on retry')
} finally {
  await browser.close()
  await local?.close()
}

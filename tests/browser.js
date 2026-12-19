import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const dev = process.env.TARGET ? null : await createServer({ server:{host:'127.0.0.1',port:0} })
await dev?.listen()
const url = process.env.TARGET || dev.resolvedUrls.local[0]+'ping-pong/'
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors = []
const button = (p,act) => p.locator('[data-act="'+act+'"]').first()
async function page(path='',mobile=false) {
  const p=await browser.newPage({viewport:mobile ? {width:390,height:844}:{width:900,height:590},hasTouch:mobile,isMobile:mobile})
  p.setDefaultTimeout(7500)
  if(process.env.TRACE) p.on("console", m=>console.log(m.text().slice(0,100)))
  p.on('pageerror', e=>errors.push(e.message))
  p.on('console', msg=>{ if (msg.type()==='error') errors.push(msg.text().slice(0,170)) })
  await p.goto(new URL(path,url).href)
  await p.locator('#court').waitFor()
  if(process.env.TRACE) await p.evaluate(()=>new MutationObserver(()=>console.log(performance.now().toFixed(0),document.querySelector("#rally").textContent,document.querySelector("#guidance").textContent,document.querySelector("#recap").textContent)).observe(document.querySelector("#match"),{childList:true,subtree:true}))
  return p
}
const waitForText = (p,selector,pattern) => p.locator(selector).filter({hasText:pattern}).first().waitFor()
async function serve(p,key='Space') {
  await p.keyboard.down(key)
  await waitForText(p,'#guidance',/Release to serve/)
  await p.waitForTimeout(180)
  await p.keyboard.up(key)
}
async function returnBall(p,key='Space') {
  // Exercise the actual release cue shown to a player, without reading game state.
  await p.evaluate(key=>new Promise((resolve,reject)=>{
    const expiry = performance.now()+5500
    let held = false
    function check() {
      const hint=document.querySelector('#guidance')
      if (!held && hint.textContent.includes('to charge')) {
        window.dispatchEvent(new KeyboardEvent('keydown',{code:key}))
        held = true
      }
      if (hint.classList.contains('now')) {
        if (!held) window.dispatchEvent(new KeyboardEvent('keydown',{code:key}))
        window.dispatchEvent(new KeyboardEvent('keyup',{code:key}))
        resolve()
      } else if (performance.now()>expiry) reject(new Error('Missed release cue. '+hint.textContent))
      else requestAnimationFrame(check)
    }
    check()
  }),key)
}
try {
  const p=await page()
  await button(p,'help').click()
  await waitForText(p,'dialog',/aim on/)
  await p.keyboard.press('Escape')
  await button(p,'settings').click()
  await button(p,'level2').click()
  await button(p,'back').click()
  await button(p,'cpu').click()
  await p.waitForTimeout(910)
  await p.mouse.move(661,191)
  await waitForText(p,'#guidance.warning',/Wide/)
  await p.keyboard.press('Space',{delay:140})
  await waitForText(p,'#recap','Wide!')
  await waitForText(p,'#guidance','CPU scores!')
  assert.equal(await p.locator('#score2').textContent(),'1')
  await p.mouse.move(390,196)
  await waitForText(p,'#guidance','Mouse to aim')
  await serve(p)
  await returnBall(p)
  await waitForText(p,'#rally',/Rally\s+3/)
  await p.keyboard.press('Escape')
  await button(p,'resume').click()
  await p.keyboard.press('Escape')
  await button(p,'home').click()
  console.log('Wide serve, CPU point, legal rally, timing, pause and return to menu passed')
  await button(p,'multi').click()
  await button(p,'local').click()
  await p.keyboard.down('ArrowUp')
  await waitForText(p,'#guidance.warning','Long')
  await p.keyboard.up('ArrowUp')
  await p.mouse.move(474,170)
  await waitForText(p,'#guidance','Mouse to aim')
  await serve(p)
  await returnBall(p,'KeyW')
  await waitForText(p,'#rally',/Rally\s+2/)
  await button(p,'pause').click()
  await button(p,'home').click()
  console.log('Keyboard aim, corrected deep serve and same-device rally passed')
  await button(p,'multi').click()
  await button(p,'create').click()
  const code=(await p.locator('.code').innerText()).trim()
  assert.match(code,/^[A-Z2-9]{6}$/)
  const b=await page('#'+code)
  await Promise.all([p,b].map(client=>client.locator('#match').waitFor()))
  await serve(p)
  await returnBall(b)
  await Promise.all([p,b].map(client=>waitForText(client,'#rally',/Rally\s+2/)))
  await Promise.all([waitForText(p,'#score2','1'),waitForText(b,'#score1','1')])
  if (process.env.FULL_MATCH) {
    // Win the next four points as the guest, then start another match.
    for (let i=1;i<5;i++) {
      const server = i===2 || i===3 ? b : p
      await waitForText(server,'#guidance',/Mouse to aim/)
      await serve(server)
      if (server===p) await returnBall(b)
      await Promise.all([waitForText(p,'#score2',String(i+1)),waitForText(b,'#score1',String(i+1))])
    }
    await p.locator('#finish').waitFor()
    await button(p,'skip').click()
    await waitForText(p,'dialog',/Defeat/)
    await waitForText(b,'dialog',/You win/)
    await waitForText(p,'.series',/0W · 1L · 1 loss streak/)
    await waitForText(b,'.series',/1W · 0L · 1 win streak/)
    await button(p,'replay').click()
    await waitForText(b,'dialog',/rematch!/)
    await button(b,'replay').click()
    await waitForText(b,'#guidance',/Mouse to aim/)
    await waitForText(p,'#score2','0')
    await serve(b)
    await waitForText(p,'#guidance',/charge/)
    console.log('Full match, rematch, score reset and switched serve passed')
    await p.mouse.move(450,282)
    await waitForText(p,'#guidance.warning','Net')
    await returnBall(p)
    await Promise.all([p,b].map(client=>waitForText(client,'#recap','Net!')))
    await Promise.all([waitForText(p,'#score2','1'),waitForText(b,'#score1','1')])
    await b.mouse.move(460,141)
    await waitForText(b,'#guidance.warning','Long')
    await b.keyboard.press('Space',{delay:120})
    await Promise.all([p,b].map(client=>waitForText(client,'#recap','Long!')))
    await Promise.all([waitForText(p,'#score1','1'),waitForText(b,'#score2','1')])
    console.log('Online net fault and guest long serve with mirrored calls and scores passed')
  }
  await b.close()
  await waitForText(p,'dialog',/Friend left/)
  if (process.env.FULL_MATCH) {
    await p.reload()
    await button(p,'daily').click()
    await button(p,'records').click()
    await waitForText(p,'.rivalry',/0W · 1L · 1 loss streak/)
    console.log('Replay, mirrored rivalry streaks and browser persistence passed')
  }
  await p.close()
  console.log('Invite, online return, mirrored scores and disconnect passed')
  const mobile=await page('',true)
  await button(mobile,'cpu').tap()
  await mobile.touchscreen.tap(14,630)
  await waitForText(mobile,'#recap','Wide!')
  await waitForText(mobile,'#guidance.warning','Wide')
  await mobile.touchscreen.tap(178,355)
  await waitForText(mobile,'#guidance',/CPU to return/)
  await mobile.close()
  console.log('Off-table and legal touch serves passed')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await dev?.close()
}

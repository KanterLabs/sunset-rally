// Drive real controls in two isolated browser profiles, online or against Vite.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

const dev=process.env.TARGET?null:await createServer({server:{host:'127.0.0.1'}})
await dev?.listen()
const url=process.env.TARGET||dev.resolvedUrls.local[0]+'ping-pong/'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[]
const click=(p,act)=>p.locator('[data-act="'+act+'"]:visible').first().click()
const see=(p,sel,hasText)=>p.locator(sel).filter({hasText}).first().waitFor({timeout:6500})
async function page() {
  const p=await browser.newPage({viewport:{width:920,height:600}})
  p.setDefaultTimeout(8500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100))})
  await p.goto(url)
  return p
}
async function returns(p,count) {
  await p.evaluate(count=>new Promise((resolve,reject)=>{
    const end=performance.now()+7200
    let holding=false,cleared=true
    function act(ms) {
      const cue=document.querySelector('#guidance')
      if (!cue.classList.contains('now')) cleared=true
      if (!holding && cleared && cue.textContent.includes('to charge')) {
        holding=true
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))
      }
      if (holding && cue.classList.contains('now')) {
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}))
        holding=false
        cleared=false
        if (--count===0) return resolve()
      }
      if(ms>end) return reject(new Error('No cue: '+cue.textContent))
      requestAnimationFrame(act)
    }
    requestAnimationFrame(act)
  }),count)
}
try {
  const a=await page()
  await click(a,'daily')
  assert.equal(await a.locator('progress').count(),3)
  await click(a,'records')
  await see(a,'.club','Best comeback')
  await click(a,'gear')
  assert.equal(await a.locator('.list-item:disabled').count(),3)
  await click(a,'back')
  await click(a,'bosses')
  assert.equal(await a.locator('.list-item').count(),5)
  await click(a,'boss3')
  await see(a,'#p2','Nova')
  await a.keyboard.down('Space')
  await see(a,'#guidance','Overcharged')
  await a.keyboard.up('Space')
  await click(a,'pause')
  await click(a,'home')
  console.log('Challenges, records, gear, boss match and overcharge passed')
  await click(a,'courts')
  await click(a,'court5')
  await click(a,'rules')
  await click(a,'rule3')
  await a.reload()
  await see(a,'#selected-rule','Chaos')
  await see(a,'#venue','Rainy Street')
  await click(a,'multi')
  await click(a,'create')
  const code=(await a.locator('.code').textContent()).trim()
  const b=await page()
  await click(b,'multi')
  await b.fill('#join input',code)
  await b.locator('#join button').click()
  await see(b,'#pace','Rainy Street')
  await click(b,'emote0')
  await see(a,'#bubble','Rival · Nice shot!')
  await a.keyboard.down('Space')
  await see(a,'#guidance','Release to serve')
  await a.mouse.move(386,215)
  await a.mouse.move(557,208)
  await a.keyboard.up('Space')
  await returns(b,1)
  await see(a,'#twist','3 balls')
  await returns(a,3)
  await see(b,'#rally',/Rally\s+5/)
  await see(a,'#score1','1')
  await see(b,'#score2','1')
  await b.close()
  await see(a,'dialog','Friend left')
  console.log('Room code, synchronized court, emotes and three successive Chaos returns passed')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await dev?.close()
}

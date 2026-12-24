// Play through the visible card controls, using a real server and separate
// storage contexts. Invitations and private room credentials stay in memory.
import { chromium,webkit } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const local=process.env.TARGET?null:await preview({preview:{host:'127.0.0.1',port:0}})
const base=new URL('/',process.env.TARGET||local.resolvedUrls.local[0])
const game=new URL('crazy-eights/',base).href
const folder=process.env.ARTIFACTS||'test-results/eights'
await mkdir(folder,{recursive:true})
const browser=await (process.env.WEBKIT?webkit:chromium).launch()
const errors=[]
const snap=(p,name)=>p.screenshot({path:folder+'/'+name+'.png'})
async function page(mobile=false) {
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1200,height:750},isMobile:mobile,hasTouch:mobile})
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    let last
    window.WebSocket=class extends WebSocket {
      constructor(...args) {super(...args);last=this}
    }
    window.dropConnection=()=>last.close(4001)
  })
  return p
}
const wait=(p,selector,text)=>p.locator(selector).filter({hasText:text}).first().waitFor()
const hand=p=>p.locator('#hand button').evaluateAll(cards=>cards.map(c=>c.dataset.card))
const canAct=p=>p.locator('#turn.mine').isVisible()
async function turn(p) {
  const before=await hand(p)
  if(!before.length)return
  const btn=p.locator('#hand button:enabled').first()
  if(await btn.count()) {
    const wild=await btn.evaluate(el=>el.classList.contains('wild'))
    // Aim at the exposed left corner in compact, overlapping hands.
    await btn.click({position:{x:12,y:21}})
    if(wild&&before.length>1)await p.locator('[data-suit="1"]').click()
  } else await p.locator('#draw').click()
  await p.waitForFunction(prior=>document.querySelector('#panel[open] #reveal')||
    document.querySelector('#hand').childElementCount!==prior||!document.querySelector('#turn.mine'),before.length)
}
async function complete(players) {
  for(let n=0;n<800;n++) {
    if(await players[0].locator('#again').isVisible())return
    for(const p of players) {
      if(await p.locator('#reveal').isVisible()) {
        assert.equal((await hand(p)).length,0)
        await p.locator('#reveal').click()
      }
      if(await canAct(p)) {await turn(p);break}
    }
    await players[0].waitForTimeout(110)
  }
  assert.fail('Game did not finish')
}
try {
  const a=await page(),b=await page(true)
  await a.goto(base.href)
  await a.locator('#records svg').waitFor()
  await a.evaluate(()=>document.fonts.ready)
  assert.equal(await a.locator('.game').count(),3)
  await snap(a,'launcher')
  await a.locator('.ice').focus()
  await a.keyboard.press('ArrowRight')
  await a.keyboard.press('Enter')
  await a.waitForURL(game)
  await a.locator('#solo svg').first().waitFor()
  await a.evaluate(()=>document.fonts.ready)
  await snap(a,'home')
  await a.click('#mascot')
  await a.locator('.love').waitFor()
  await a.click('#learn')
  await wait(a,'dialog','Bunny hop')
  await a.click('#ok')
  await a.click('#solo')
  await wait(a,'#rival','Zeus')
  await a.waitForTimeout(650)
  await snap(a,'solo')
  assert.equal((await hand(a)).length,7)
  await complete([a])
  await a.locator('#again').click()
  await wait(a,'#turn','Zeus')
  await a.click('#leave')
  await a.click('#quit')
  await a.click('#arcade')
  await a.click('#records')
  await wait(a,'[data-record=eights-v1] strong','1')
  await a.keyboard.press('Escape')
  console.log('Launcher, illustrated deck, petting Zeus, full CPU game, rematch and records passed')
  await b.goto(game)
  await b.locator('#solo svg').first().waitFor()
  await b.evaluate(()=>document.fonts.ready)
  await snap(b,'phone')
  await b.tap('#multi')
  await b.tap('#local')
  await b.tap('[data-size="8"]')
  assert.equal((await hand(b)).length,0)
  await b.tap('#reveal')
  await b.waitForTimeout(650)
  assert.equal(await b.locator('.seat').count(),8)
  await snap(b,'portrait')
  await b.setViewportSize({width:844,height:390})
  await snap(b,'landscape')
  await b.setViewportSize({width:390,height:844})
  await complete([b])
  await wait(b,'#title',/Player [1-8] wins|tie/)
  await b.tap('#quit')
  console.log('Touch layout, hidden hands and complete pass-and-play game passed')
  await a.click('.cards')
  await a.click('#multi')
  await a.click('#create')
  const code=(await a.locator('#code').innerText()).trim()
  assert.match(code,/^[A-Z2-9]{6}$/)
  await b.goto(game+'#'+code)
  await wait(a,'#players','2 of 8')
  await a.click('#deal')
  const both=f=>Promise.all([a,b].map(f))
  await both(p=>p.locator('#ping').filter({hasText:/ms/}).waitFor())
  await both(p=>p.locator('#hand button').first().waitFor())
  const first=await both(hand)
  assert.equal(new Set(first.flat()).size,14)
  const third=await page()
  await third.goto(game+'#'+code)
  await wait(third,'#warning','full')
  await third.close()
  await turn(a)
  await b.waitForTimeout(300)
  const dealt=await both(hand)
  await b.evaluate(()=>window.dropConnection())
  await both(p=>wait(p,'#recovery[open]','Resuming'))
  await both(p=>p.locator('#recovery').waitFor({state:'hidden'}))
  assert.deepEqual(await both(hand),dealt)
  await snap(b,'online')
  await complete([a,b])
  await both(p=>p.locator('#again').waitFor())
  const titles=await both(p=>p.locator('#title').innerText())
  assert.deepEqual(titles.map(s=>s.toLowerCase()).sort(),['friend wins!','you win!'])
  await a.click('#again')
  await wait(b,'#vote','rematch')
  await b.tap('#again')
  await wait(b,'#turn',/Your turn|Draw a card/)
  await wait(a,'#turn',/Friend/)
  assert.deepEqual((await both(hand)).map(h=>h.length),[7,7])
  await b.tap('#leave')
  await b.tap('#quit')
  await wait(a,'#title','Friend left')
  assert.deepEqual(errors,[])
  console.log('Online invite, hands, seat limit, recovery, final results, rematch, switched lead and leave passed')
} finally {
  await browser.close()
  await local?.close()
}

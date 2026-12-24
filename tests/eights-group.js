// Eight isolated browsers, a full hand, a vote from every seat and a dropout.
// Never save active room codes or credentials in the result.
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const local=process.env.TARGET?null:await preview({preview:{host:'127.0.0.1',port:0}})
const url=new URL('/crazy-eights/',process.env.TARGET||local.resolvedUrls.local[0]).href
const folder=process.env.ARTIFACTS||'test-results/eights'
await mkdir(folder,{recursive:true})
const browser=await chromium.launch()
const errors=[]
async function open() {
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
async function table(p) {
  return p.evaluate(()=>({
    seats:[...document.querySelectorAll('.seat b')].map(s=>Number(s.textContent)),
    turn:[...document.querySelectorAll('.seat')].findIndex(el=>el.classList.contains('active')),
    cards:[...document.querySelectorAll('#hand button')].map(el=>el.dataset.card),
    mine:document.querySelector('#turn').classList.contains('mine'),
    top:document.querySelector('#discard .face')?.ariaLabel,
    over:document.querySelector('#turn').textContent==='Hand complete'
  }))
}
try {
  const players=await Promise.all(Array.from({length:8},open))
  const all=fn=>Promise.all(players.map(fn))
  const host=players[0]
  await host.goto(url)
  await host.tap('#multi')
  await host.tap('#create')
  const code=(await host.locator('#code').innerText()).trim()
  assert(await host.isDisabled('#deal'))
  for(let i=1;i<8;i++) {
    const p=players[i]
    if(i===1) {
      await p.goto(url)
      await p.tap('#multi')
      await p.fill('input',code)
      await p.tap('form button')
    } else await p.goto(url+'#'+code)
    await p.locator('#players').filter({hasText:'You’re P'+(i+1)}).waitFor()
    assert.equal(await p.locator('#deal').count(),0)
  }
  await host.locator('#players').filter({hasText:'8 of 8'}).waitFor()
  const ninth=await open()
  await ninth.goto(url+'#'+code)
  await ninth.locator('#warning').filter({hasText:'full'}).waitFor()
  await ninth.close()
  await host.tap('#deal')
  await all(p=>p.locator('.seat.active').waitFor())
  const initial=await all(table)
  assert.equal(new Set(initial.flatMap(d=>d.cards)).size,40)
  assert(initial.every(s=>s.seats.length===8&&s.cards.length===5&&s.turn===0))
  await host.waitForTimeout(530)
  await host.screenshot({path:folder+'/eight-seats.png'})
  console.log('Eight seats with code and invite joins, host deal, ninth seat refused and private cards passed')
  for(let i=0;i<350;i++) {
    const data=await all(table)
    if(data.every(t=>t.over))break
    const acting=data.findIndex(t=>t.mine)
    if(acting<0||!data.every(t=>t.turn===acting&&t.top===data[acting].top&&
        String(t.seats)===String(data[acting].seats))) {
      await host.waitForTimeout(110)
      continue
    }
    assert.equal(data.filter(t=>t.mine).length,1)
    assert.deepEqual(data.map(t=>t.cards.length),data[0].seats)
    const page=players[acting]
    const btn=page.locator('#hand button:enabled').first()
    if(await btn.count()) {
      const wild=await btn.evaluate(el=>el.classList.contains('wild'))
      await btn.tap({position:{x:11,y:21}})
      if(wild&&data[acting].cards.length>1)await page.tap('[data-suit="2"]')
    } else await page.tap('#draw')
    await page.waitForFunction(n=>document.querySelector('#hand').childElementCount!==n||
      !document.querySelector('#turn.mine'),data[acting].cards.length)
    await page.waitForTimeout(75)
  }
  await all(p=>p.locator('#again').waitFor())
  const titles=await all(p=>p.locator('#title').textContent())
  const winner=titles.indexOf('You win!')
  assert(winner>=0)
  assert(titles.every((t,i)=>t===(i===winner?'You win!':'Player '+(winner+1)+' wins!')))
  await Promise.all(players.slice(1).map(p=>p.tap('#again')))
  await host.locator('#vote').filter({hasText:'7 of 8'}).waitFor()
  await host.tap('#again')
  await all(p=>p.locator('.seat:nth-child(2).active').waitFor())
  await players[1].tap('#leave')
  await players[1].tap('#quit')
  await host.locator('.seat:nth-child(2)').filter({hasText:'Bot'}).waitFor()
  await host.waitForFunction(()=>document.querySelector('#call').textContent!=='First to empty your hand wins')
  assert.deepEqual(errors,[])
  console.log('All eight synced a full game, agreed on winner and rematch, then Zeus took over a departing hand')
} finally {
  await browser.close()
  await local?.close()
}

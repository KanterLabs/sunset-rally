// Real room transport with a delayed, uneven downlink and an abrupt break.
// Never store session frames, room codes or resume credentials in evidence.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
const local=process.env.TARGET?null:await preview({preview:{host:'127.0.0.1',port:0}})
const base=new URL('/',process.env.TARGET||local.resolvedUrls.local[0])
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[]
async function page(url) {
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  p.setDefaultTimeout(13000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    let latest,frames=0
    window.WebSocket=class extends WebSocket {
      constructor(...args) {
        super(...args)
        latest=this
        let due=0
        this.addEventListener('message',e=>{
          if(typeof e.data!=='string')frames++
          const now=performance.now()
          due=Math.max(due,now+35+(frames%4)*9)
          setTimeout(()=>this.handler?.(e),due-now)
        })
      }
      set onmessage(fn){this.handler=fn}
    }
    window.breakLink=()=>latest.close(4001)
    window.binaryCount=()=>frames
  })
  await p.goto(url)
  return p
}
try {
  for(const hockey of [true,false]) {
    const url=new URL(hockey?'air-hockey/':'ping-pong/',base)
    const a=await page(url.href)
    const button=name=>hockey?'#'+name:'[data-act="'+name+'"]'
    assert.equal(await a.locator('#ping').count(),0)
    await a.tap(button('multi'))
    await a.tap(button('create'))
    const code=(await a.locator(hockey?'#code':'.code').innerText()).trim()
    const b=await page(url.href+'#'+code)
    const both=fn=>Promise.all([a,b].map(fn))
    await both(p=>p.locator('#ping').filter({hasText:/Good|Fair|Poor/}).waitFor())
    if(hockey) {
      await b.keyboard.down('ArrowRight')
      await both(p=>p.locator('#round').waitFor({state:'hidden'}))
      await b.keyboard.up('ArrowRight')
    } else {
      await a.keyboard.press('Space',{delay:150})
      await b.locator('#guidance').filter({hasText:/charge/}).waitFor()
    }
    await b.evaluate(()=>window.breakLink())
    await both(p=>p.locator('#recovery[open]').filter({hasText:'Resuming in'}).waitFor())
    const scores=p=>p.locator(hockey?'#scoreboard b':'.score b').allTextContents()
    const before=await both(scores)
    assert.deepEqual(before[0],before[1].toReversed())
    await a.waitForTimeout(1100)
    assert.deepEqual(await both(scores),before)
    await both(p=>p.locator('#recovery').waitFor({state:'hidden'}))
    if(hockey) {
      const frames=await b.evaluate(()=>window.binaryCount())
      await b.keyboard.down('ArrowLeft')
      await b.waitForFunction(n=>window.binaryCount()>n+25,frames)
      await b.keyboard.up('ArrowLeft')
    } else {
      await both(p=>p.locator('#recap').waitFor())
      assert.deepEqual(await both(scores),[['1','0'],['0','1']])
      await a.locator('#guidance').filter({hasText:/charge/}).waitFor()
      await a.keyboard.press('Space',{delay:80})
      await b.locator('#guidance').filter({hasText:/charge/}).waitFor()
    }
    assert((await both(p=>p.evaluate(()=>window.binaryCount()))).every(n=>n>0))
    await b.evaluate(()=>window.breakLink())
    await a.locator('#recovery button').click()
    await a.locator(button(hockey?'solo':'cpu')).waitFor()
    assert.equal(await a.locator('#ping').count(),0)
    await both(p=>p.close())
    console.log(url.pathname,'delayed frames, active disconnect, frozen score, countdown, continued play and leave passed')
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await local?.close()
}

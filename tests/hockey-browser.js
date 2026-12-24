// Drive both seats over real WebSockets and validate what each browser displays.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const local=process.env.TARGET?null:await preview({preview:{host:'127.0.0.1',port:0}})
const base=new URL('/',process.env.TARGET||local.resolvedUrls.local[0])
const artifacts=process.env.ARTIFACTS||'test-results/arcade'
await mkdir(artifacts,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[],evidence=[]
const check=description=>{ console.log(description); evidence.push(description) }
const snap=(p,name)=>p.screenshot({path:artifacts+'/'+name+'.png'})
async function page(width,height,touch=false) {
  const p=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch})
  p.setDefaultTimeout(14000)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
const wait=(p,selector,txt)=>p.locator(selector).filter({hasText:txt}).first().waitFor()
const quit=async p=>{
  await p.locator('#pause').click()
  await p.locator('#home-btn').click()
  await p.locator('#solo').waitFor()
}
try {
  const p=await page(1360,820)
  const res=await p.goto(base.href)
  const revision=res.headers()['x-game-revision']
  await p.locator('#records svg').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('/three-'))),false)
  assert.equal(await p.locator('.game img').evaluateAll(images=>images.every(i=>i.naturalWidth>0)),true)
  await snap(p,'arcade')
  await p.click('#records')
  await wait(p,'dialog','Best rally')
  await p.keyboard.press('Escape')
  await p.click('#sound')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Enter')
  await p.waitForURL('**/air-hockey/')
  await p.locator('[aria-label="Enable sound"]').waitFor()
  await p.click('#sound')
  await p.click('#help')
  await wait(p,'dialog','Bank it')
  await p.keyboard.press('Escape')
  await p.click('[data-level="2"]')
  await p.reload()
  await p.locator('[data-level="2"][aria-pressed=true]').waitFor()
  await snap(p,'hockey')
  await p.click('#solo')
  await wait(p,'.pink','CPU')
  await p.keyboard.down('Space')
  await p.locator('#round').waitFor({state:'hidden'})
  await p.waitForTimeout(320)
  await snap(p,'match')
  await wait(p,'#rally',/slam/i)
  await p.keyboard.up('Space')
  await p.keyboard.press('Escape')
  await wait(p,'dialog','Paused')
  await p.click('#resume')
  await quit(p)
  await p.click('#back')
  await p.locator('.sunset').click()
  await p.locator('#help svg').waitFor()
  await p.locator('#arcade-home').click()
  await p.locator('.ice').waitFor()
  check('Launcher, lazy loading, game links, saved settings, charged CPU return and pause passed')
  const q=await page(390,844,true)
  await q.goto(base.href)
  await q.locator('#records svg').waitFor()
  await snap(q,'phone')
  await q.locator('.ice').tap()
  await q.locator('#multi').tap()
  await q.locator('#local').tap()
  await wait(q,'.blue','Blue')
  const session=await q.context().newCDPSession(q)
  const touch=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  for(const [width,height] of [[390,844],[844,390]]){
    await q.setViewportSize({width,height})
    await q.waitForTimeout(250)
    const box=await q.locator('#surface').boundingBox()
    const wide=width>height
    const finger=(x,y,id)=>({x:box.x+x*box.width,y:box.y+y*box.height,id})
    const both=wide?[finger(.2,.3,1),finger(.8,.7,2)]:[finger(.7,.8,1),finger(.3,.2,2)]
    await touch('touchStart',both)
    await q.waitForTimeout(440)
    // Read visible sprites, not a test-only game state. Both touches must
    // control distinct colors with the handle offset toward the center.
    await snap(q,'touch-'+width)
    const centers=await q.evaluate(()=>{
      const f=document.querySelector('#surface')
      const {width:w,height:h}=f
      const data=f.getContext('2d').getImageData(0,0,w,h).data
      return [1,-1].map(s=>{
        let x=0,y=0,n=0
        for(let i=0;i<data.length;i+=4) {
          // Ignore the golden puck and its trail in the neutral zone.
          const side=w>h?.5-(i/4)%w/w:Math.floor((i/4)/w)/h-.5
          if(s*side<.08)continue
          if(data[i+3]<192 || (data[i+2]-data[i])*s<50)continue
          x+=(i/4)%w;y+=Math.floor((i/4)/w);n++
        }
        return {x:x/n/w,y:y/n/h,n}
      })
    })
    for(const [i,v] of centers.entries()){
      assert(v.n>15)
      const s=i?-1:1
      assert.ok(wide?s*(v.x-(i?.8:.2))>.035:s*((i?.2:.8)-v.y)>.035,JSON.stringify(v))
      assert(Math.abs((wide?v.y:v.x)-(wide?(i?.7:.3):(i?.3:.7)))<.09,JSON.stringify(v))
    }
    await touch('touchEnd',[])
  }
  await quit(q)
  check('Two independent fingers and thumb offsets passed in portrait and landscape')
  await p.click('.ice')
  await p.click('#multi')
  await p.click('#create')
  const code=(await p.locator('#code').innerText()).trim()
  assert.match(code,/^[A-Z2-9]{6}$/)
  await q.goto(new URL('air-hockey/#'+code,base).href)
  await Promise.all([p,q].map(tab=>wait(tab,'.pink','Rival')))
  await p.keyboard.down('Space')
  await q.keyboard.down('Space')
  await Promise.all([p,q].map(tab=>wait(tab,'#rally',/slam/i)))
  await p.keyboard.up('Space')
  await q.keyboard.up('Space')
  const third=await page(600,800)
  await third.goto(new URL('air-hockey/#'+code,base).href)
  await wait(third,'#warning','full')
  await third.close()
  check('Online room, invite, synchronized slam and full-room rejection passed')
  // Get both mallets out of the serve lane and wait for a complete match.
  for(const tab of [p,q]) {
    const box=await tab.locator('#surface').boundingBox()
    await tab.mouse.move(box.x+box.width*.08,box.y+box.height*.92)
  }
  await Promise.all([p,q].map(tab=>tab.locator('#again').waitFor({timeout:100000})))
  const score=tab=>tab.locator('.scores span').allTextContents()
  const first=await score(p),second=await score(q)
  assert(first.includes('7'))
  assert.deepEqual(second,first.toReversed())
  await snap(p,'result')
  await p.click('#again')
  await wait(q,'#vote','rematch')
  await q.click('#again')
  await Promise.all([p,q].map(tab=>tab.locator('#again').waitFor({state:'hidden'})))
  await Promise.all([p,q].map(tab=>wait(tab,'#rally','First to 7')))
  for(const tab of [p,q])assert.deepEqual(await tab.locator('#scoreboard b').allTextContents(),['0','0'])
  await q.close()
  await wait(p,'dialog','Friend left')
  await p.keyboard.press('Escape')
  await p.click('#back')
  await p.click('#records')
  assert.equal(await p.locator('#stats [data-record="hockey-v1"] strong').first().textContent(),'1')
  assert.deepEqual(errors,[])
  check('Mirrored final scores, two-party rematch, disconnect and saved match count passed')
  await writeFile(artifacts+'/browser.json',JSON.stringify({revision,evidence,first,second,errors},null,2)+'\n')
} finally {
  await browser.close()
  await local?.close()
}

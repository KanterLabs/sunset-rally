// Exercise two actual WebSocket seats and the production input/prediction path.
// In the local run, shape just one player with FIFO delay, jitter and stalls.
// This counts application bytes. The shaping budget also reserves space for
// TLS and TCP/IP, but does not attempt to model congestion control or radio.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {WebSocket} from 'ws'
import {installHockey} from '../server/hockey.js'
import {matchClock} from '../shared/network.js'
import {packMove,unpackTable} from '../shared/hockey-wire.js'
import {prediction,perspective} from '../src/hockey/prediction.js'

const server=process.env.TARGET?null:createServer()
if(server) {
  installHockey(server)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
}
const origin=server?'http://127.0.0.1:'+server.address().port:new URL(process.env.TARGET).origin
const now=()=>performance.now()/1000
const peers=[]
const limited=process.env.KBPS?Number(process.env.KBPS):server?24:0
const oneWayMs=Number(process.env.ONE_WAY_MS??55)
let start=Infinity
function pipe(cap,headers,waits){
  let free=0,due=0,n=0
  return (size,callback)=>{
    if(!cap)return callback()
    const t=now()
    if(t>=start)waits.push(1000*Math.max(0,free-t))
    free=Math.max(t,free)+(size+headers)*.008/cap
    const ms=oneWayMs+Math.sin(++n*89)*12+(n%119===0?100:0)
    due=Math.max(due,free+ms/1000)
    setTimeout(callback,(due-t)*1000)
  }
}
async function seat(cap){
  const ws=new WebSocket(origin.replace('http','ws')+'/hockey',{origin,autoPong:false,handshakeTimeout:6000})
  const upWait=[],downWait=[]
  const up=pipe(cap,80,upWait),down=pipe(cap,76,downWait)
  const time=matchClock(now),engine=prediction()
  const c={ws,cap,time,engine,upWait,downWait,table:0,frames:0,moves:0,bytes:0,probes:0,rates:{},ages:[]}
  peers.push(c)
  function send(raw,pong=false) {
    const n=typeof raw==='string'?Buffer.byteLength(raw):raw.byteLength
    if(now()>=start)c.bytes+=n
    up(n,()=>{if(ws.readyState===1)pong?ws.pong(raw):ws.send(raw)})
  }
  c.json=data=>send(JSON.stringify(data))
  let lastProbe=-Infinity,global
  c.remote={now:time.now,send(type,data,at) {
    assert.equal(type,'input')
    const pulse=now()-lastProbe>=1
    if(pulse)lastProbe=now()
    const packet=packMove(data,at,pulse?now():null)
    assert([11,15].includes(packet.byteLength))
    send(packet)
    if(now()>=start)c.moves++
    return true
  }}
  ws.on('ping',b=>{
    if(now()>=start)c.bytes+=b.length
    down(b.length,()=>send(b,true))
  })
  ws.on('message',(b,binary)=>{
    if(now()>=start)c.bytes+=b.length
    down(b.length,()=>{
      if(ws.readyState!==1)return
      if(!binary) {
        const d=JSON.parse(b)
        if(d.type==='created')c.code=d.code
        if(d.type==='session'){
          assert.equal(d.hockey,3)
          c.side=d.side
          time.seed(d.now)
          c.json({type:'probe',at:now()})
        }
        if(d.type==='echo')time.echo(d)
        assert(!['recovery','left','expired'].includes(d.type))
        return
      }
      global=unpackTable(b,c.side,time.now(),global,now())
      if(global.echo){time.echo(global.echo);c.probes++}
      c.game=perspective(global,c.side)
      engine.update(c.game,time.now())
      if(now()>=start) {
        c.table+=b.length
        c.frames++
        c.rates[global.rate]=(c.rates[global.rate]||0)+1
      }
    })
  })
  await once(ws,'open')
  return c
}
async function wait(check){
  const end=now()+7
  while(!check()){
    if(now()>end)throw Error('Timed out establishing test room')
    await sleep(5)
  }
}
try{
  const a=await seat(limited),b=await seat(0)
  a.json({type:'create',version:2,hockey:3})
  await wait(()=>a.code)
  b.json({type:'join',code:a.code,version:2,hockey:3})
  await wait(()=>a.game&&b.game)
  const begin=now()
  start=begin+2.5
  const duration=Number(process.env.SECONDS_TO_TEST||17)
  let last=begin
  for(let tick=0;now()<start+duration;tick++) {
    const t=now()
    for(const c of peers){
      const cmd={x:2.8*Math.sin(t*3.1+c.side)+.68*Math.sin(t*9),y:5+.96*Math.sin(t*2.18+c.side),held:Math.floor(t*1.76)%2===1}
      const view=c.engine.frame(c.game,cmd,c.remote,t-last)
      assert(Number.isFinite(view.puck.x)&&Number.isFinite(view.players[0].x))
      if(t>=start&&c.game.phase==='live')c.ages.push(1000*(c.time.now()-c.game.now))
    }
    last=t
    if(peers.every(c=>c.game.phase==='over'))break
    await sleep(Math.max(1,(begin+(tick+1)/60-now())*1000))
  }
  const seconds=now()-start
  for(const c of peers){
    const p95=values=>Math.round(values.sort((a,b)=>a-b)[Math.floor(values.length*.95)])
    const ages=c.ages
    const stats={capKbps:c.cap||'open',rates:c.rates,seconds:+seconds.toFixed(1),tableBytes:+(c.table/c.frames).toFixed(1),
      ...(c.cap?{oneWayMs,p95UpQueueMs:p95(c.upWait),p95DownQueueMs:p95(c.downWait)}:{}),
      totalBytesPerSecond:Math.round(c.bytes/seconds),p95AgeMs:p95(ages),
      framesOver200msPercent:+(100*ages.filter(t=>t>200).length/ages.length).toFixed(1),clockReplies:c.probes}
    console.log(JSON.stringify(stats))
    assert(c.ws.readyState===1&&c.frames>50&&c.moves>50&&c.game.ack[0]>50)
    assert(ages.length>50&&stats.tableBytes<45&&c.probes>3)
    if(server&&c.cap===24)assert(stats.totalBytesPerSecond<1450)
  }
  if(server&&limited===24)assert(b.rates[60]&&a.frames<b.frames)
  for(const c of peers)c.json({type:'leave'})
}finally{
  for(const c of peers)c.ws.close()
  server?.close()
}

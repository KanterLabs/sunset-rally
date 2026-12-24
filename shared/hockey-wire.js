// Negotiated only on /hockey. Every snapshot has absolute positions, puck
// velocity, power, scores and the receiving player's input acknowledgement.
// Hits, goals and other non-replaceable updates also carry the full event.
import {DT,clamp} from './hockey.js'

export const RATES=[10,15,20,30,60]
const phases=['ready','live','goal','over']
const events=['none','serve','hit','slam','rail','goal']
const view=b=>b instanceof ArrayBuffer?new DataView(b):new DataView(b.buffer,b.byteOffset,b.byteLength)
const ms=t=>Math.round(t*1000)
function seconds(n,near,period) {
  return (n+Math.round((near*1000-n)/period)*period)/1000
}
// 24 bits cover over 46 hours at 90 inputs/s. A round expires in 30 minutes.
function u24(v,i,n) {
  v.setUint16(i,n,true)
  v.setUint8(i+2,n>>>16)
}
const get24=(v,i)=>v.getUint16(i,true)+v.getUint8(i+2)*65536
export function point(x,y) {
  return clamp(Math.round(x*400)+2048,0,4095) | (clamp(Math.round(y*240)+2048,0,4095)<<12)
}
function xy(v,i) {
  const n=get24(v,i)
  return {x:((n&4095)-2048)/400,y:((n>>>12)-2048)/240}
}

// A 5-bit hint describes the age of the last snapshot. It can only slow
// this player's stream. The server bounds all timing claims independently.
export function packMove(action,at,probe) {
  const v=new DataView(new ArrayBuffer(probe==null?11:15))
  v.setUint8(0,128 | (clamp(Math.round(action.age*125),0,31)<<2) | (probe==null?0:2) | Number(action.held))
  v.setUint16(1,action.round,true)
  u24(v,3,action.seq)
  v.setUint16(6,ms(at),true)
  u24(v,8,point(action.x,action.y))
  if(probe!=null)v.setUint32(11,ms(probe),true)
  return v.buffer
}
export function unpackMove(bytes,now) {
  const v=view(bytes)
  if(!v.byteLength)return null
  const flags=v.getUint8(0)
  if(!(flags&128)||v.byteLength!==(flags&2?15:11))return null
  return {type:'input',round:v.getUint16(1,true),seq:get24(v,3),held:!!(flags&1),
    at:seconds(v.getUint16(6,true),now,65536),...xy(v,8),age:((flags>>2)&31)*.008,
    probe:flags&2?v.getUint32(11,true):undefined}
}

export function packTable(g,round,now,ack,rate,detail,echo) {
  // Header, puck, two paddles with optional targets and charge timers,
  // optional phase timer, event and clock response. Maximum 61 bytes.
  const v=new DataView(new ArrayBuffer(64))
  let flags=128|phases.indexOf(g.phase)|(detail?64:0)
  v.setUint16(1,round,true)
  u24(v,3,ack)
  v.setUint32(6,ms(now),true)
  v.setUint8(10,g.score[0]|(g.score[1]<<4))
  v.setUint8(11,(g.last+1)|(clamp(Math.round((g.hitLock||0)/DT),0,15)<<2))
  v.setUint8(12,RATES.indexOf(rate)|(echo?8:0))
  u24(v,13,point(g.puck.x,g.puck.y))
  v.setInt16(16,Math.round(g.puck.vx*1000),true)
  v.setInt16(18,Math.round(g.puck.vy*1000),true)
  let j=20
  for(let i=0;i<2;i++) {
    const p=g.players[i],pos=point(p.x,p.y),aim=point(p.tx,p.ty)
    u24(v,j,pos);j+=3
    if(pos!==aim) {
      flags|=4<<i
      u24(v,j,aim);j+=3
    }
    if(p.held||p.charge||p.armed||p.cool) {
      flags|=16<<i
      u24(v,j,Number(p.held)|(Math.round(p.charge*127)<<1)|
        (Math.round(p.cool/DT)<<8)|(Math.round(p.armed/DT)<<17))
      j+=3
    }
  }
  if(g.phase!=='live') {
    v.setUint16(j,Math.max(0,ms(g.timer)),true);j+=2
  }
  if(detail) {
    const e=g.event
    v.setUint8(j++,e?events.indexOf(e.kind)|((e.side+1)<<3)|(e.bank?32:0)|(e.own?64:0):0)
    u24(v,j,g.seq);j+=3
    u24(v,j,point(e?.x??0,e?.y??0));j+=3
    v.setUint16(j,g.rally,true);j+=2
    v.setUint16(j,g.best,true);j+=2
    v.setUint16(j,Math.round(g.fastest*1000),true);j+=2
  }
  if(echo) {
    v.setUint32(j,echo.stamp,true)
    v.setUint16(j+4,clamp(ms(now-echo.received),0,65535),true)
    v.setUint16(j+6,ms(echo.peer),true)
    j+=8
  }
  v.setUint8(0,flags)
  return v.buffer.slice(0,j)
}

// Decode in server coordinates. Rotate the guest view only after decoding,
// so the next frame can safely reuse the previous event and records.
export function unpackTable(bytes,side,near,previous,localTime) {
  const v=view(bytes),flags=v.getUint8(0),mode=v.getUint8(12)
  const rate=RATES[mode&7]
  if(!(flags&128)||!rate||mode>15)throw Error('Invalid table')
  const round=v.getUint16(1,true),score=v.getUint8(10),lock=v.getUint8(11)
  const g={type:'state',phase:phases[flags&3],round,rate,ack:[0,0],
    now:seconds(v.getUint32(6,true),near,4294967296),score:[score&15,score>>4],
    last:(lock&3)-1,hitLock:(lock>>2)*DT,cpu:null,idle:0,banks:0,quiet:0,timer:0,
    puck:{...xy(v,13),vx:v.getInt16(16,true)/1000,vy:v.getInt16(18,true)/1000},players:[]}
  g.ack[side]=get24(v,3)
  let j=20
  for(let i=0;i<2;i++) {
    const pos=xy(v,j);j+=3
    const aim=flags&(4<<i)?xy(v,j):pos
    if(aim!==pos)j+=3
    const power=flags&(16<<i)?get24(v,j):0
    if(flags&(16<<i))j+=3
    // Physics derives paddle velocities from the target on every step.
    g.players.push({...pos,tx:aim.x,ty:aim.y,vx:0,vy:0,held:!!(power&1),
      charge:((power>>1)&127)/127,cool:((power>>8)&511)*DT,armed:(power>>17)*DT})
  }
  if(g.phase!=='live'){g.timer=v.getUint16(j,true)/1000;j+=2}
  if(flags&64) {
    const e=v.getUint8(j++)
    g.seq=get24(v,j);j+=3
    g.event=e?{kind:events[e&7],id:g.seq,side:((e>>3)&3)-1,bank:!!(e&32),own:!!(e&64),...xy(v,j)}:null
    j+=3
    g.rally=v.getUint16(j,true);j+=2
    g.best=v.getUint16(j,true);j+=2
    g.fastest=v.getUint16(j,true)/1000;j+=2
  } else {
    if(previous?.round!==round)throw Error('Missing initial table')
    for(const key of ['seq','event','best','fastest','rally'])g[key]=previous[key]
  }
  if(mode&8) {
    // Exclude time the response spent waiting for the next table update.
    g.echo={at:seconds(v.getUint32(j,true),localTime,4294967296)+v.getUint16(j+4,true)/1000,
      now:g.now,peer:v.getUint16(j+6,true)/1000}
    j+=8
  }
  if(j!==v.byteLength)throw Error('Invalid table length')
  return g
}

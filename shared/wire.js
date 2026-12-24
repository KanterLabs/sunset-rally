// Only the high-rate game messages are binary. Room setup, results and
// infrequent events stay readable. All times are monotonic seconds.
const MOVE=1, HOLD=2, RELEASE=3, TABLE=4, PRESS=5
const phases=['ready','live','goal','over']
const events=['serve','hit','slam','rail','goal']
const paddle=['x','y','vx','vy','tx','ty','charge','cool','armed']
const disc=['x','y','vx','vy']
function packet(size,kind) {
  const view=new DataView(new ArrayBuffer(size))
  view.setUint8(0,kind)
  return view
}
function viewOf(data) {
  return data instanceof ArrayBuffer?new DataView(data):
    new DataView(data.buffer,data.byteOffset,data.byteLength)
}
function write(view,at,fields,object) {
  for(const field of fields) {
    view.setFloat32(at,object[field],true)
    at+=4
  }
}
function read(view,at,fields) {
  const result={}
  for(const field of fields) {
    result[field]=view.getFloat32(at,true)
    at+=4
  }
  return result
}
export function encodeAction(type,data,at) {
  if(type==='input'){
    const v=packet(24,MOVE)
    v.setUint16(1,data.round,true)
    v.setUint32(3,data.seq,true)
    v.setFloat64(7,at,true)
    write(v,15,['x','y'],data)
    v.setUint8(23,Number(data.held))
    return v.buffer
  }
  if(type==='hold'||type==='release'){
    const v=packet(type==='hold'?13:25,type==='hold'?HOLD:RELEASE)
    v.setUint32(1,data.seq,true)
    v.setFloat64(5,at,true)
    if(type==='release')write(v,13,['x','depth','spin'],data.aim)
    return v.buffer
  }
  return JSON.stringify({type,...data})
}
export function decodeAction(data,hockey) {
  const v=viewOf(data)
  if(!v.byteLength)return null
  const kind=v.getUint8(0)
  if(hockey) {
    if(kind!==MOVE||v.byteLength!==24)return null
    return {type:'input',round:v.getUint16(1,true),seq:v.getUint32(3,true),
      at:v.getFloat64(7,true),...read(v,15,['x','y']),held:v.getUint8(23)===1}
  }
  if(!((kind===HOLD&&v.byteLength===13)||(kind===RELEASE&&v.byteLength===25)))return null
  return {type:kind===HOLD?'hold':'release',seq:v.getUint32(1,true),at:v.getFloat64(5,true),
    aim:kind===RELEASE?read(v,13,['x','depth','spin']):undefined}
}
export function encodePress(player,seq,time) {
  const v=packet(14,PRESS)
  v.setUint8(1,player)
  v.setUint32(2,seq,true)
  v.setFloat64(6,time,true)
  return v.buffer
}
// One table can be sent to both players. Each has a separate input watermark.
export function encodeTable(game,round,now,ack) {
  const v=packet(148,TABLE)
  v.setUint16(1,round,true)
  v.setUint8(3,phases.indexOf(game.phase))
  v.setFloat64(4,now,true)
  v.setFloat32(12,game.timer,true)
  v.setUint8(16,game.score[0])
  v.setUint8(17,game.score[1])
  v.setUint16(18,game.rally,true)
  v.setUint16(20,game.best,true)
  v.setFloat32(22,game.fastest,true)
  v.setInt8(26,game.last)
  v.setFloat32(27,Math.max(0,game.hitLock||0),true)
  write(v,31,disc,game.puck)
  for(let i=0;i<2;i++) {
    const start=47+i*41
    write(v,start,paddle,game.players[i])
    v.setUint8(start+36,Number(game.players[i].held))
    v.setUint32(start+37,ack[i],true)
  }
  const e=game.event
  if(e) {
    v.setUint8(129,events.indexOf(e.kind)+1)
    v.setInt8(130,e.side)
    v.setUint32(131,e.id,true)
    write(v,135,['x','y'],e)
    v.setUint8(143,(e.bank?1:0)|(e.own?2:0))
  }
  v.setFloat32(144,game.quiet,true)
  return v.buffer
}
export function decodeState(data) {
  const v=viewOf(data)
  if(v.byteLength===14 && v.getUint8(0)===PRESS)
    return {type:'press',player:v.getUint8(1),seq:v.getUint32(2,true),time:v.getFloat64(6,true)}
  if(v.byteLength!==148||v.getUint8(0)!==TABLE)throw Error('Unknown game frame')
  const seq=v.getUint32(131,true)
  const event=seq?{kind:events[v.getUint8(129)-1],side:v.getInt8(130),id:seq,...read(v,135,['x','y'])}:null
  if(event?.kind==='goal') {
    event.bank=!!(v.getUint8(143)&1)
    event.own=!!(v.getUint8(143)&2)
  }
  return {
    type:'state',round:v.getUint16(1,true),phase:phases[v.getUint8(3)],now:v.getFloat64(4,true),
    timer:v.getFloat32(12,true),score:[v.getUint8(16),v.getUint8(17)],rally:v.getUint16(18,true),
    best:v.getUint16(20,true),fastest:v.getFloat32(22,true),last:v.getInt8(26),hitLock:v.getFloat32(27,true),
    puck:read(v,31,disc),players:[47,88].map(start=>({...read(v,start,paddle),held:!!v.getUint8(start+36)})),
    ack:[v.getUint32(84,true),v.getUint32(125,true)],seq,event,quiet:v.getFloat32(144,true),
    cpu:null,idle:0,banks:0
  }
}

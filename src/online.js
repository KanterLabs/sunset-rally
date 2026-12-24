import { decodeState,encodeAction } from '../shared/wire.js'
import { matchClock,REJOIN } from '../shared/network.js'
import { connectionUI } from './connection-ui.js'

const clock=()=>performance.now()/1000
export function connect(action,code,options,receive,leave,path='/play',hockeyWire) {
  const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+path
  const time=matchClock(clock)
  const ui=connectionUI(path==='/hockey',leave)
  let ws,session,watchdog,retry,interval,deadline=0,attempt=0,paused=false,closed=false
  let compact=false,side,table,probeTimer
  function cancelProbe() {
    clearTimeout(probeTimer)
    probeTimer=null
  }
  function clearSocket() {
    cancelProbe()
    clearTimeout(watchdog)
    clearInterval(interval)
    clearTimeout(retry)
    if(!ws)return
    ws.onopen=ws.onmessage=ws.onclose=null
    ws.close()
    ws=null
  }
  function send(type,data={},at=time.now()) {
    if(paused||ws?.readyState!==WebSocket.OPEN)return false
    if(compact&&type==='input') {
      const stamp=probeTimer!=null?clock():null
      ws.send(hockeyWire.packMove(data,at,stamp))
      cancelProbe()
    } else ws.send(encodeAction(type,data,at))
    return true
  }
  function probe() {
    cancelProbe()
    if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'probe',at:clock()}))
  }
  function pulse() {
    // When the paddle is moving, add the clock sample to its next message.
    // An idle player or a paused match still has a working watchdog.
    if(compact&&!paused&&table&&table.phase!=='over')probeTimer=setTimeout(probe,125)
    else probe()
  }
  function echo(data) {
    clearTimeout(watchdog)
    watchdog=setTimeout(recover,3700)
    time.echo(data)
    ui.quality(time.meter,data.peer,table?.rate)
  }
  function pause(own,now,countdown) {
    if(!paused)receive({type:'paused'})
    paused=true
    time.pause(now)
    ui.pause(own,countdown)
  }
  function recover() {
    clearSocket()
    if(closed)return
    deadline ||= clock()+REJOIN
    if(!session||clock()>=deadline)return receive({type:'disconnected'})
    pause(true,time.now())
    retry=setTimeout(open,Math.min(1600,180*2**attempt++))
  }
  function open() {
    if(deadline&&clock()>=deadline)return recover()
    const socket=ws=new WebSocket(url)
    socket.binaryType='arraybuffer'
    watchdog=setTimeout(recover,deadline?2800:8500)
    socket.onopen=()=>{
      if(socket!==ws||closed)return
      socket.send(JSON.stringify(session?{type:'resume',...session}:{type:action,code,...options,version:2}))
    }
    socket.onclose=()=>{if(ws===socket)recover()}
    socket.onmessage=event=>{
      if(closed||socket!==ws)return
      let data
      if(typeof event.data==='string')data=JSON.parse(event.data)
      else if(compact) {
        table=hockeyWire.unpackTable(event.data,side,time.now(),table,clock())
        if(table.echo)echo(table.echo)
        data=table
      } else data=decodeState(event.data)
      if(data.type==='expired')return receive({type:'disconnected'})
      if(data.type==='session') {
        session={code:data.code,token:data.token}
        compact=!!hockeyWire&&data.hockey===3
        if(compact) {
          side=data.side
          table=null
          time.seed(data.now)
        }
        deadline=attempt=0
        clearTimeout(watchdog)
        watchdog=setTimeout(recover,3700)
        probe()
        interval=setInterval(pulse,1000)
      }
      if(data.type==='echo')return echo(data)
      if(data.type==='recovery')return pause(false,data.now,data.countdown)
      if(data.type==='resumed'||data.type==='created'&&paused) {
        paused=false
        time.resume(data.now??time.now())
        ui.resume()
        probe()
      }
      if(data.type==='state')time.seed(data.now,data.latency)
      receive(data)
    }
  }
  open()
  return {
    send,now:time.now,
    get queued(){return ws?.bufferedAmount>0},
    get paused(){return paused},
    close() {
      closed=true
      if(ws?.readyState===WebSocket.OPEN)ws.send('{"type":"leave"}')
      clearSocket()
      ui.remove()
    }
  }
}

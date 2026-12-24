import { decodeState,encodeAction } from '../shared/wire.js'
import { matchClock,REJOIN } from '../shared/network.js'
import { connectionUI } from './connection-ui.js'

const clock=()=>performance.now()/1000
export function connect(action,code,options,receive,leave,path='/play') {
  const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+path
  const time=matchClock(clock)
  const ui=connectionUI(path==='/hockey',leave)
  let ws,session,watchdog,retry,interval,deadline=0,attempt=0,paused=false,closed=false
  function clearSocket() {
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
    ws.send(encodeAction(type,data,at))
    return true
  }
  function probe() {
    if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'probe',at:clock()}))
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
      const data=typeof event.data==='string'?JSON.parse(event.data):decodeState(event.data)
      if(data.type==='expired')return receive({type:'disconnected'})
      if(data.type==='session') {
        session={code:data.code,token:data.token}
        deadline=attempt=0
        clearTimeout(watchdog)
        watchdog=setTimeout(recover,3700)
        probe()
        interval=setInterval(probe,1000)
      }
      if(data.type==='echo') {
        clearTimeout(watchdog)
        watchdog=setTimeout(recover,3700)
        time.echo(data)
        return ui.quality(time.meter,data.peer)
      }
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
    get paused(){return paused},
    close() {
      closed=true
      if(ws?.readyState===WebSocket.OPEN)ws.send('{"type":"leave"}')
      clearSocket()
      ui.remove()
    }
  }
}

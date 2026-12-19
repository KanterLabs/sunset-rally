export function connect(action, code, options, receive, path='/play') {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://')+location.host+path)
  const watchdog = setTimeout(()=>ws.close(),8500)
  function send(type, data={}) {
    if (ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify({type,...data}))
  }
  ws.onopen = ()=>send(action,{code,...options})
  ws.onmessage = event=>{
    clearTimeout(watchdog)
    receive(JSON.parse(event.data))
  }
  ws.onclose = ()=>{
    clearTimeout(watchdog)
    receive({type:'disconnected'})
  }
  return {
    send,
    close() {
      clearTimeout(watchdog)
      ws.onmessage = ws.onclose = ws.onopen = null
      ws.close()
    },
  }
}

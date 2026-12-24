import './connection.css'

export function connectionUI(hockey,leave) {
  const ping=document.createElement('div')
  ping.id='ping'
  ping.hidden=true
  document.querySelector(hockey?'header':'#telemetry').append(ping)
  const dialog=document.createElement('dialog')
  dialog.id='recovery'
  dialog.setAttribute('aria-labelledby','network-status')
  dialog.innerHTML='<h2>Game paused</h2><p id="network-status" role="status"></p><button>Leave room</button>'
  dialog.oncancel=e=>e.preventDefault()
  dialog.querySelector('button').onclick=leave
  document.body.append(dialog)
  let timer
  return {
    quality(meter,peer,rate) {
      const {rtt,jitter}=meter
      const quality=rtt>.18||jitter>.06?'Poor':rtt>.1||jitter>.025?'Fair':'Good'
      ping.dataset.quality=quality
      ping.textContent=quality+' · '+Math.round(rtt*1000)+' ms'
      if(rate) {
        const target=document.createElement('span')
        target.textContent=rate+' Hz'
        ping.append(target)
      }
      ping.title='Your round trip'+(peer?' · Friend '+Math.round(peer*1000)+' ms':'')+
        (rate?' · Target '+rate+' updates per second':'')
      ping.hidden=false
    },
    pause(own,countdown) {
      clearInterval(timer)
      const label=dialog.querySelector('p')
      if(countdown==null)label.textContent=own?'Reconnecting…':'Waiting for your friend to reconnect…'
      else {
        const end=performance.now()+countdown*1000
        const update=()=>{
          const seconds=Math.ceil((end-performance.now())/1000)
          label.textContent=seconds>0?'Resuming in '+seconds:'Ready…'
        }
        update()
        timer=setInterval(update,100)
      }
      if(!dialog.open)dialog.showModal()
    },
    resume() {
      clearInterval(timer)
      dialog.close()
    },
    remove() {
      this.resume()
      dialog.remove()
      ping.remove()
    }
  }
}

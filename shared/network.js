// The server samples transport pongs, the browser samples application echoes.
// Use a short median to reject one-off stalls and adapt to a route change.
export function latencyMeter() {
  const samples=[]
  let rtt=0,jitter=0
  return {
    sample(seconds) {
      if(!Number.isFinite(seconds)||seconds<0||seconds>5)return
      samples.push(seconds)
      if(samples.length>5)samples.shift()
      const sorted=samples.slice().sort((a,b)=>a-b)
      const mid=sorted[Math.floor((sorted.length-1)/2)]
      jitter=samples.length===1?0:jitter*.75+Math.abs(seconds-rtt)*.25
      rtt=samples.length<=2?mid:rtt*.55+mid*.45
    },
    get rtt(){return rtt},
    get jitter(){return jitter},
    get transit(){return Math.min(.15,rtt*.5)},
    get grace(){return Math.min(.16,rtt*.5+Math.min(.025,.008+jitter*.5))}
  }
}

// A client timestamp can only refine a small window around measured transit.
// The server owns the limit even if a client sends an arbitrary clock value.
export function inputTime(now,client,meter) {
  const low=now-meter.grace
  const high=Math.min(now,now-meter.transit+.012+Math.min(.012,meter.jitter*.5))
  return Number.isFinite(client)?Math.max(low,Math.min(high,client)):now-meter.transit
}
export const REJOIN=20, COUNTDOWN=3

// Match time stops during recovery. Only a fresh server frame can restart it.
// Filter clock samples separately from RTT so a delayed echo can't move play
// backward. A new time base is required after every pause.
export function matchClock(clock) {
  const meter=latencyMeter()
  let offset=null,frozen=null,measured=false
  return {
    meter,
    now:()=>frozen??(clock()+(offset??0)),
    seed(now,transit=0) {
      if(offset===null)offset=now+transit-clock()
    },
    pause(now) { frozen=now },
    resume(now) {
      frozen=null
      offset=now+meter.transit-clock()
      measured=false
    },
    echo(data) {
      const time=clock(),dt=time-data.at
      if(dt<0||dt>2)return
      meter.sample(dt)
      if(data.frozen||frozen!==null||dt>meter.rtt+.032)return
      const sample=data.now+dt/2-time
      if(!measured || offset===null)offset=sample
      else offset+=Math.max(-.004,Math.min(.004,(sample-offset)*.25))
      measured=true
    }
  }
}

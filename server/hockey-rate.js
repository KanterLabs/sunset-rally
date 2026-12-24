import {RATES} from '../shared/hockey-wire.js'

// Start at a rate that fits a weak link. Re-check each player's path
// separately. A fast player never pays for a slow peer's connection.
export function delivery(now) {
  let level=1,since=now,goodSince=now,blocked=false,total=0,count=0,slow=0
  let next=now,full=now,peak=0
  return {
    get rate(){return RATES[level]},
    due(at){return at+.0001>=next},
    refresh(at){return at>=full},
    sent(at,detail,goal,urgent=false) {
      const period=goal ? .2 : 1/RATES[level]
      // Keep the cadence anchored when a timer wakes a physics step late.
      // Never try to send a backlog after an event or a longer stall.
      next=(urgent||at-next>=period ? at : next)+period
      if(detail)full=at+1
    },
    // Elapsed time since the last table, echoed in the next movement.
    // It includes time waiting for the next sample. The minimum RTT is
    // independently measured with a WebSocket ping even on an idle client.
    observe(now,input) {
      if(!Number.isFinite(input.age)||!Number.isFinite(input.at))return
      const trip=Math.max(0,now-input.at)+input.age
      total+=trip
      peak=Math.max(peak,trip)
      if(trip>.30)slow++
      count++
    },
    update(now,meter,queued) {
      blocked ||= queued
      if(now-since<.5)return
      const period=1/RATES[level]
      const mean=count?Math.max(0,total/count-period/2):0
      const delay=Math.max(mean,meter.rtt)+Math.min(.075,meter.jitter*.7)
      const congested=blocked||slow>=2||peak>.4
      const target=congested||delay>.26?0:delay>.162?1:delay>.132?2:delay>.105?3:4
      // Fall back promptly on pressure. Raise one tier at a time only
      // after sustained headroom, with a margin to avoid oscillation.
      if(target<level) {
        level=target
        goodSince=now+2
      } else if(target===level||!meter.rtt||delay>[.22,.15,.123,.097,0][level]) {
        goodSince=Math.max(goodSince,now)
      } else if(now-goodSince>=1.5) {
        level++
        goodSince=now
      }
      since=now
      blocked=false
      total=count=slow=peak=0
    }
  }
}

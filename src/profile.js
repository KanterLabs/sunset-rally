import { kit, rules, stats } from '../shared/arcade.js'

const storageKey='sunset-v1'
const challenges=[
  ['corners',5,'Land 5 deep corner shots'],
  ['spins',6,'Bend 6 shots with a flick'],
  ['rally',8,'Reach an 8-hit rally'],
  ['perfect',4,'Time 4 perfect hits'],
  ['wins',2,'Win 2 matches'],
  ['rally',30,'Survive a 30-hit rally'],
  ['hits',20,'Hit the ball 20 times'],
]
export const GEAR=[
  {name:'Golden paddle',icon:'Crown',goal:'Beat any boss',bit:1},
  {name:'Fireball',icon:'Flame',goal:'Land a perfect return',bit:2},
  {name:'Rainbow trail',icon:'Rainbow',goal:'Complete a daily challenge',bit:4}
]
function nextDay(profile,timestamp) {
  const day=Math.floor(timestamp/86400000)
  if (profile.daily?.day!==day) profile.daily={day,progress:{},claimed:[]}
}
export function quests(profile,timestamp=Date.now()) {
  nextDay(profile,timestamp)
  const {day,progress,claimed}=profile.daily
  // One target for placement or spin, one for endurance and one for timing or wins.
  const today=[day%2, [2,6,5][day%3], 3+(Math.floor(day/2)%2)]
  return today.map(i=>{
    const [key,goal,name]=challenges[i]
    return {key,goal,name,count:Math.min(goal,progress[key] || 0),done:claimed.includes(key)}
  })
}

export function loadProfile() {
  let raw={}
  try { raw=JSON.parse(localStorage.getItem(storageKey)) || {} } catch {}
  const id = /^[a-f0-9]{32}$/.test(raw.id) ? raw.id :
    Array.from(crypto.getRandomValues(new Uint8Array(16)), v=>v.toString(16).padStart(2,'0')).join('')
  const p={
    audio:true,motion:!matchMedia('(prefers-reduced-motion:reduce)').matches,best:0,
    fastest:0,comeback:0,wins:0,games:0,perfect:0,beat:[],rivalries:{},...raw,
    level:[0,1,2].includes(raw.level)?raw.level:1,...rules(raw),id,
    unlocked:kit(raw.unlocked),gear:kit(raw.gear)&kit(raw.unlocked),
  }
  nextDay(p,Date.now())
  saveProfile(p)
  return p
}
export function saveProfile(p) {
  try { localStorage.setItem(storageKey,JSON.stringify(p)) } catch {}
}

export function recordDuel(profile,key,win) {
  const r=profile.rivalries[key] ?? {wins:0,losses:0,streak:0}
  if (win) {
    r.wins++
    r.streak=Math.max(0,r.streak)+1
  } else {
    r.losses++
    r.streak=Math.min(0,r.streak)-1
  }
  profile.rivalries[key]=r
  profile.lastDuel=key
  return r
}

// Count deltas from authoritative match totals so repeated WebSocket snapshots
// and the final replay cannot award the same challenge twice.
export function track(profile,me,duel) {
  let previous=stats(),finished=false
  const awards=[]
  function update(match,timestamp=Date.now()) {
    if (finished) return
    const before=profile.unlocked
    nextDay(profile,timestamp)
    const today=profile.daily.progress
    const now=match.stats[me]
    profile.fastest=Math.max(profile.fastest,now.fastest)
    profile.best=Math.max(profile.best,match.best)
    profile.perfect+=now.perfect-previous.perfect
    for (const key of ['hits','spins','corners','perfect']) {
      today[key]=(today[key]||0)+now[key]-previous[key]
    }
    today.rally=Math.max(today.rally||0,match.rally)
    previous={...now}
    if (now.perfect) profile.unlocked|=2
    if (match.phase==='over') {
      finished=true
      profile.games++
      const win=match.winner===me
      if (duel) recordDuel(profile,duel,win)
      if (win) {
        profile.wins++
        profile.comeback=Math.max(profile.comeback,now.deficit)
        today.wins=(today.wins||0)+1
        if (match.boss!==null) {
          if (!profile.beat.includes(match.boss)) profile.beat.push(match.boss)
          profile.unlocked|=1
        }
      }
    }
    for (const q of quests(profile,timestamp)) {
      if (q.count===q.goal && !q.done) {
        profile.daily.claimed.push(q.key)
        profile.unlocked|=4
        awards.push('Daily complete · '+q.name)
      }
    }
    for (const g of GEAR) if ((before ^ profile.unlocked)&g.bit) awards.push('Unlocked · '+g.name)
    saveProfile(profile)
  }
  return {update,awards,duel}
}

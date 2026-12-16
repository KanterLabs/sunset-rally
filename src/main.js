import './base.css'
import './ui/game.css'
import * as ui from './ui/ui.js'
import { createCourt } from './world/scene.js'
import { newMatch, tick, canAct, hold, swing } from '../shared/match.js'
import { LIMIT, clamp, side } from '../shared/court.js'
import { projectMatch } from './game.js'
import { connect } from './online.js'
import { audio, sound, unlock } from './sound.js'

const clock = () => performance.now()/1000
const { $ } = ui
const court = createCourt($('#court'),$('#island'))
const settings = { level:1,audio:true,motion:!matchMedia('(prefers-reduced-motion:reduce)').matches,best:0 }
try { Object.assign(settings,JSON.parse(localStorage.getItem('sunset-v1') || '{}')) } catch {}
function save() {
  try { localStorage.setItem('sunset-v1',JSON.stringify(settings)) } catch {}
}
function syncSettings() {
  audio(settings.audio)
  ui.updateMute(settings.audio)
  ui.setBest(settings.best)
}
syncSettings()

let mode, m, remote, room, offset=0, frozen=null, me=0
let lastSeq=0, bounced=false, pressed=null
const keys = new Set()
const contacts = new Map()
const aim = [{x:0,depth:1.7},{x:0,depth:1.7}]
const matchTime = () => (frozen ?? clock())+offset

function reset() {
  lastSeq=0
  bounced=false
  pressed=null
  frozen=null
  keys.clear()
  contacts.clear()
  aim.forEach(a=>{a.x=0;a.depth=1.7})
}
function home() {
  remote?.close()
  remote = m = mode = room = null
  me=offset=0
  reset()
  ui.showHome(false)
  court.playing(false)
}
function start(which) {
  mode=which
  reset()
  if (mode!=='online') m=newMatch(clock(),mode==='cpu'?settings.level:null)
  ui.showHome(true)
  court.playing(true)
}
function onlineEvent(data) {
  switch (data.type) {
    case 'created':
      room=data.code
      ui.waiting(room,home)
      break
    case 'state': {
      const first = !m || (m.phase==='over' && data.game.phase!=='over')
      m=data.game
      me=data.player
      const timeDiff=data.now+Math.min(.04,data.latency)-clock()
      if (first) {offset=timeDiff;start('online')}
      else offset=.8*offset+.2*timeDiff
      if (!canAct(m,me)) pressed=null
      break
    }
    case 'rematch':
      ui.end(m,me,mode,data.player===me?'Waiting for your friend…':'Your friend wants a rematch!')
      break
    case 'unavailable':
      home()
      ui.multi('Room unavailable. Check the code or create a room.')
      break
    case 'left':
    case 'disconnected':
      home()
      ui.disconnected(data.type==='left'?'Friend left':'Disconnected')
      break
  }
}
function join(code) {
  ui.waiting(null,home)
  remote=connect(code?'join':'create',code,onlineEvent)
}
async function copyInvite(link) {
  const content = link ? location.origin+'/#'+room : room
  try {
    await navigator.clipboard.writeText(content)
    if ($('#wait')) $('#wait').textContent = link?'Link copied!':'Code copied!'
  } catch {
    const p=$('#wait')
    if (p) {
      p.textContent = content
      p.style.userSelect='text'
      window.getSelection()?.selectAllChildren(p)
    }
  }
}
function pause() {
  if (!m || m.phase==='over' || ui.showing()) return
  if (!remote) frozen=clock()
  keys.clear()
  ui.pause(mode,resume)
}
function resume() {
  if (frozen!==null) {
    offset-=clock()-frozen
    frozen=null
    m.press=[null,null]
    pressed=null
  }
  ui.dismiss()
}

const actions = {
  cpu:()=>start('cpu'), local:()=>start('local'), multi:()=>ui.multi(),
  home, help:ui.help, settings:()=>ui.settings(settings), back:ui.goBack, pause, resume,
  mute:()=>{settings.audio=!settings.audio;syncSettings();save()},
  audio:()=>{actions.mute();ui.settings(settings)},
  motion:()=>{settings.motion=!settings.motion;save();ui.settings(settings)},
  create:()=>join(), code:()=>copyInvite(false), copy:()=>copyInvite(true),
  replay:()=>remote?remote.send('rematch'):start(mode)
}
document.addEventListener('click', e=>{
  const btn=e.target.closest('[data-act]')
  if (!btn) return
  const act=btn.dataset.act
  if (act.startsWith('level')) {
    settings.level=Number(act.slice(-1))
    save()
    ui.settings(settings)
  } else actions[act]?.()
  sound('click')
  if (e.detail) btn.blur()
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  if (e.target.id==='join') join(e.target.elements.room.value.trim().toUpperCase())
})
function charge(p) {
  if (!m || ui.showing() || !canAct(m,p)) return
  if (p===me) pressed=clock()
  if (remote) remote.send('hold',{seq:m.seq})
  else hold(m,p,matchTime())
}
function release(p) {
  if (p===me) pressed=null
  if (!m || !canAct(m,p) || frozen!==null) return
  if (remote) remote.send('release',{seq:m.seq,aim:aim[p]})
  else swing(m,p,matchTime(),aim[p])
}
function keyPlayer(code) {
  if (code==='Space') return me
  if (mode==='local' && code==='KeyW') return 1
}
window.addEventListener('keydown',e=>{
  unlock()
  if (ui.showing()) return
  if (e.code==='Escape') { e.preventDefault();pause();return }
  if (!m) return
  if (e.code==='Space') e.preventDefault()
  if (e.repeat) return
  keys.add(e.code)
  const player=keyPlayer(e.code)
  if (player!==undefined) charge(player)
})
window.addEventListener('keyup',e=>{
  keys.delete(e.code)
  const player=keyPlayer(e.code)
  if (player!==undefined) release(player)
})
function point(e,p) {
  const flip = p===1 && mode==='local'
  const cursor = court.aimAt(e.clientX,flip?innerHeight-e.clientY:e.clientY)
  cursor.x*=side(me)
  aim[p]=cursor
}
window.addEventListener('pointermove',e=>{
  if (!m || ui.showing()) return
  if (e.pointerType==='mouse') point(e,me)
  else if (contacts.has(e.pointerId)) point(e,contacts.get(e.pointerId))
})
window.addEventListener('pointerdown',e=>{
  unlock()
  if (!m || ui.showing() || e.target!==$('#court') || e.button!==0) return
  const p=mode==='local' && e.pointerType!=='mouse' && e.clientY<innerHeight/2?1:me
  point(e,p)
  contacts.set(e.pointerId,p)
  $('#court').setPointerCapture(e.pointerId)
  charge(p)
})
function lift(e) {
  if (!contacts.has(e.pointerId)) return
  const p=contacts.get(e.pointerId)
  contacts.delete(e.pointerId)
  if (!ui.showing()) point(e,p)
  release(p)
}
window.addEventListener('pointerup',lift)
window.addEventListener('pointercancel',lift)
window.addEventListener('blur',()=>{
  keys.clear()
  if (mode==='online') {
    if (pressed!==null) release(me)
  } else pause()
})
function move(p,x,y,dt) {
  aim[p].x=clamp(aim[p].x+x*dt*3.1*side(me),-LIMIT,LIMIT)
  aim[p].depth=clamp(aim[p].depth+y*dt*1.8,1,2.34)
}
function effects(now) {
  const s=m.shot
  if (s && m.phase==='flight' && now<s.start) return
  if (m.seq!==lastSeq) {
    lastSeq=m.seq
    bounced=false
    if (m.phase==='flight') {
      const {p,perfect}=m.lastHit
      sound(perfect?'perfect':'hit')
      const at = {x:side(me)*s.from,y:.54,z:3.04*side(p)*side(me)}
      court.hit(at,perfect)
      if (perfect && (p===me || mode==='local')) ui.praise()
      if (m.best>settings.best) {
        settings.best=m.best
        ui.setBest(m.best)
        save()
      }
    } else if (m.phase==='over') {
      sound(m.winner===me || mode==='local'?'win':'lose')
      ui.end(m,me,mode)
    } else if (m.phase==='point') sound(m.winner===me || mode==='local'?'point':'lose')
  }
  if (!bounced && m.phase==='flight' && now>=s.start+s.duration*s.bounce) {
    bounced=true
    sound('bounce')
    court.bounce(s.x*side(me),s.depth*side(m.turn)*side(me))
  }
}
let previous=clock()
function frame() {
  const time=clock()
  const dt=clamp(time-previous,0,.09)
  previous=time
  let view=null
  if (m) {
    const now=matchTime()
    move(me,keys.has('ArrowRight')-keys.has('ArrowLeft'),keys.has('ArrowUp')-keys.has('ArrowDown'),dt)
    if (mode==='local') move(1,keys.has('KeyD')-keys.has('KeyA'),0,dt)
    if (!remote && frozen===null) tick(m,now)
    // Let players begin holding the next stroke while the opponent is returning.
    if (canAct(m,m.turn) && (mode==='local' || m.turn===me) && m.press[m.turn]===null) {
      const down = keys.has(m.turn===me?'Space':'KeyW') || [...contacts.values()].includes(m.turn)
      if (down && (m.turn!==me || pressed===null)) charge(m.turn)
    }
    view=projectMatch(m,me,aim,now,mode==='local',pressed,time)
    effects(now)
    ui.hud(m,mode,me,now,view)
  }
  court.draw(time,dt,view,!settings.motion)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

const invite=location.hash.slice(1).toUpperCase()
if (/^[A-Z2-9]{6}$/.test(invite)) {
  history.replaceState(null,'','/')
  join(invite)
}

import * as panels from './ui/arcade.js'
import { loadProfile, saveProfile, track } from './profile.js'
import { latest, rules, COURTS, EMOTES, currentShots } from '../shared/arcade.js'
import * as ui from './ui/ui.js'
import { drawArena } from './world/arenas.js'
import { thumbY } from './world/framing.js'
import { newMatch, tick, canAct, hold, swing } from '../shared/match.js'
import { AIM_DEPTH, AIM_WIDTH, HIT_HEIGHT, clamp, side } from '../shared/court.js'
import { projectMatch, createFlick, touchAim } from './game.js'
import { previewStroke,smoothCourt } from './stroke.js'
import { connect } from './online.js'
import { audio, sound, unlock } from './sound.js'

if (location.pathname==='/') document.querySelector('#arcade-home').href='/arcade'
const clock = () => performance.now()/1000
const { $ } = ui
const settings=loadProfile()
const save=()=>saveProfile(settings)
let court,arena,pendingPlay,loadError
let resizeFrame
function backdrop() {
  drawArena($('#island'),innerWidth,innerHeight,innerWidth/innerHeight<.965,arena)
}
function customize(id) {
  if (arena!==id) {
    arena=id
    backdrop()
  }
  court?.customize(id,settings.gear)
}
window.addEventListener('resize',()=>{
  cancelAnimationFrame(resizeFrame)
  resizeFrame=requestAnimationFrame(()=>{
    backdrop()
    court?.resize()
  })
})
function syncSettings() {
  audio(settings.audio)
  ui.updateMute(settings.audio)
  panels.updateHome(settings)
  customize(settings.arena)
}

let mode,m,remote,room,pair,historyTracker,offset=0,frozen=null,me=0
let preview,smooth,downAt
let lastSeq=0,pressed=null,replayStart=null,rematchStatus=''
const bounced=new Set()
const flicks=[createFlick(),createFlick()]
const keys = new Set()
const contacts = new Map()
const aim = [{x:0,depth:1.7},{x:0,depth:1.7}]
const matchTime = () => remote ? remote.now() : (frozen ?? clock())+offset

function reset() {
  preview=downAt=null
  smooth=smoothCourt()
  lastSeq=0
  bounced.clear()
  pressed=null
  replayStart=null
  rematchStatus=''
  frozen=null
  flicks.forEach(f=>f.release(clock()))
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
  syncSettings()
}
function waitForCourt(play,onCancel) {
  if (loadError) return ui.courtError()
  pendingPlay=play
  ui.panel('Loading court','<div class="spinner"></div>',()=>{
    pendingPlay=null
    onCancel?.()
    ui.dismiss()
  })
}
function start(which,boss=null) {
  if (!court) return waitForCourt(()=>start(which,boss))
  mode=which
  reset()
  if (mode!=='online') {
    offset=0
    m=newMatch(clock(),mode==='cpu'?(boss===null?settings.level:1):null,0,{...rules(settings),boss})
    m.kits=[settings.gear,0]
  }
  historyTracker=track(settings,me,mode==='online'?pair:mode==='local'?'local':null)
  customize(m.arena)
  ui.showHome(true,mode==='local')
  ui.bossLine(m)
  court.playing(true,ui.touch,mode==='local')
}
function onlineEvent(data) {
  switch (data.type) {
    case 'created':
      room=data.code
      ui.waiting(room,home)
      break
    case 'paused':
      pressed=preview=downAt=null
      contacts.clear()
      keys.clear()
      flicks.forEach(f=>f.release(clock()))
      smooth=smoothCourt()
      break
    case 'press':
      if(m && data.seq===m.seq)m.press[data.player]=data.time
      break
    case 'state': {
      const first = !m || (m.phase==='over' && data.game.phase!=='over')
      pair=data.pair
      m=data.game
      me=data.player
      if (first) start('online')
      if (!canAct(m,me)||remote.paused||preview&&m.seq!==preview.base) pressed=preview=downAt=null
      if (m.phase==='over') finishMatch()
      break
    }
    case 'rematch':
      rematchStatus=data.player===me?'Waiting for your friend…':'Your friend wants a rematch!'
      if (replayStart===null) endPanel()
      break
    case 'emote':
      ui.reaction(data.player===me?'You':'Rival',data.index)
      sound('react')
      break
    case 'unavailable':
      home()
      ui.multi(settings,'Room unavailable. Check the code or create a room.')
      break
    case 'left':
    case 'disconnected':
      home()
      ui.disconnected(data.type==='left'?'Friend left':'Disconnected')
      break
  }
}
function join(code) {
  if (!court) return waitForCourt(()=>join(code))
  ui.waiting(null,home)
  remote=connect(code?'join':'create',code,{id:settings.id,gear:settings.gear,rules:rules(settings)},onlineEvent,home)
}
async function copyInvite(link) {
  const content = link ? location.origin+location.pathname+'#'+room : room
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
addEventListener('pagehide',()=>{if(remote)home()})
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

function chooseArena(i) {
  settings.arena=(i+COURTS.length)%COURTS.length
  save()
  ui.dismiss()
  syncSettings()
}
function react(i) {
  if (mode==='online' && m.phase!=='flight' && EMOTES[i]) remote.send('emote',{index:i})
}
function finishMatch() {
  if (m.seq===lastSeq) return
  lastSeq=m.seq
  historyTracker.update(m)
  if (settings.motion && !ui.showing()) {
    replayStart=clock()
    sound('replay')
  } else showResults()
}
function endPanel() {
  ui.end(m,me,mode,historyTracker,settings,rematchStatus)
}
function showResults() {
  replayStart=null
  sound(m.winner===me || mode==='local'?'win':'lose')
  endPanel()
}
const actions = {
  reload:()=>location.reload(),
  cpu:()=>start('cpu'), local:()=>start('local'), multi:()=>ui.multi(settings),
  bosses:()=>panels.bosses(settings), courts:()=>panels.chooseCourt(settings), rules:()=>panels.chooseRules(settings),
  next:()=>chooseArena(settings.arena+1), prev:()=>chooseArena(settings.arena-1),
  skip:()=>{if(replayStart!==null)showResults()},
  home, help:ui.help, settings:()=>ui.settings(settings), back:ui.goBack, pause, resume,
  mute:()=>{
    settings.audio=!settings.audio
    try {localStorage.setItem('arcade-audio',JSON.stringify({muted:!settings.audio}))} catch {}
    syncSettings();save()
  },
  audio:()=>{actions.mute();ui.settings(settings)},
  motion:()=>{settings.motion=!settings.motion;save();ui.settings(settings)},
  create:()=>join(), code:()=>copyInvite(false), copy:()=>copyInvite(true),
  replay:()=>remote?remote.send('rematch'):start(mode,m.boss)
}
document.addEventListener('click', e=>{
  const btn=e.target.closest('[data-act]')
  if (!btn) return
  const act=btn.dataset.act
  const i=Number(act.slice(-1))
  if (['daily','records','gear'].includes(act)) panels.club(settings,act)
  else if (act.startsWith('gear') && (settings.unlocked&i)) {
    settings.gear^=i
    save()
    syncSettings()
    panels.club(settings,'gear')
  } else if (act.startsWith('emote')) react(i)
  else if (/^court\d$/.test(act)) chooseArena(i)
  else if (/^rule\d$/.test(act)) {
    settings.rule=i
    save()
    ui.dismiss()
    panels.updateHome(settings)
  } else if (/^boss\d$/.test(act)) start('cpu',i)
  else if (act.startsWith('level')) {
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
  if (!m || remote?.paused || preview || ui.showing() || !canAct(m,p)) return
  if (p===me) pressed=clock()
  if (remote) {
    downAt=remote.now()
    remote.send('hold',{seq:m.seq},downAt)
  }
  else hold(m,p,matchTime())
}
function release(p) {
  if (p===me) pressed=null
  if (!m || remote?.paused || preview || !canAct(m,p) || frozen!==null) return
  const spin=flicks[p].release(clock())
  const target={...aim[p],spin}
  if (remote) {
    if(downAt===null)return
    const at=remote.now()
    remote.send('release',{seq:m.seq,aim:target},at)
    const game=previewStroke(m,p,downAt,at,target)
    if(game)preview={base:m.seq,game,until:at+.65}
    downAt=null
  }
  else swing(m,p,matchTime(),target)
}
function keyPlayer(code) {
  if (code==='Space') return me
  if (mode==='local' && code==='KeyW') return 1
}
window.addEventListener('keydown',e=>{
  unlock()
  if (mode==='online' && /^Digit[1-4]$/.test(e.code)) {
    if (!e.repeat) react(Number(e.key)-1)
    return
  }
  if (ui.showing() || remote?.paused) return
  if (replayStart!==null && ['Escape','Space'].includes(e.code)) {
    e.preventDefault()
    showResults()
    return
  }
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
  const pad=contacts.get(e.pointerId)?.pad
  // For direct touches on the far court, keep the landing marker visible
  // beyond the fingertip. The lower control strip already aims remotely.
  const lift=e.pointerType==='touch' ? clamp(.085*innerHeight,40,84):0
  const cursor = pad ? touchAim(e.clientX/innerWidth,e.clientY/innerHeight,p===1 && mode==='local',thumbY(innerWidth,innerHeight))
    : court.aimAt(e.clientX,e.clientY-lift)
  cursor.x*=side(me)
  flicks[p].push(e.clientX/innerWidth*side(me),clock())
  aim[p]=cursor
}
window.addEventListener('pointermove',e=>{
  if (!m || ui.showing() || e.target.closest?.('button')) return
  if (e.pointerType==='mouse') point(e,me)
  else if (contacts.has(e.pointerId)) point(e,contacts.get(e.pointerId).p)
})
window.addEventListener('pointerdown',e=>{
  unlock()
  if (!m) ui.setTouch(e.pointerType==='touch')
  if (!m || ui.showing() || e.target!==$('#court') || e.button!==0) return
  if (e.pointerType==='touch' && !ui.touch) {
    ui.setTouch(true)
    court.useTouch()
  }
  const p=mode==='local' && e.pointerType!=='mouse' && e.clientY<innerHeight/2?1:me
  const pad=e.pointerType!=='mouse' && (mode==='local' || e.clientY>=innerHeight/2)
  contacts.set(e.pointerId,{p,pad})
  point(e,p)
  $('#court').setPointerCapture(e.pointerId)
  charge(p)
})
function lift(e) {
  if (!contacts.has(e.pointerId)) return
  const {p}=contacts.get(e.pointerId)
  if (!ui.showing()) point(e,p)
  contacts.delete(e.pointerId)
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
  if (x) flicks[p].push(aim[p].x*.25,clock())
  aim[p].x=clamp(aim[p].x+x*dt*3.3*side(me),-AIM_WIDTH,AIM_WIDTH)
  aim[p].depth=clamp(aim[p].depth+y*dt*2.65,0,AIM_DEPTH)
}
function effects(now) {
  if (m.phase==='over') return finishMatch()
  if (m.seq!==lastSeq && now>=m.started) {
    lastSeq=m.seq
    historyTracker.update(m)
    if (m.phase==='flight') {
      const s=latest(m)
      const {p,perfect}=m.lastHit
      sound(s.super?'super':perfect?'perfect':'hit')
      court.hit({x:side(me)*s.from,y:HIT_HEIGHT,z:s.fromZ*side(p)*side(me)},perfect)
      if (!s.fault && (p===me || mode==='local')) {
        ui.hitFeedback(m.lastHit,s,mode==='local')
      }
    } else {
      bounced.clear()
      if (m.phase==='point') {
        sound(m.winner===me || mode==='local'?'point':'lose')
        if ((m.score[0]+m.score[1])%2===1) ui.bossLine(m)
      }
    }
  }
  for (const s of currentShots(m)) {
    if (!s.fault && !bounced.has(s.id) && m.phase==='flight' && now>=s.start+s.duration*s.bounce) {
      bounced.add(s.id)
      sound('bounce')
      court.bounce(s.x*side(me),s.depth*side(s.receiver)*side(me))
    }
  }
}
let previous=clock()
function frame() {
  const time=clock()
  const dt=clamp(time-previous,0,.09)
  previous=time
  if(remote?.paused)return requestAnimationFrame(frame)
  let view=null
  if (m) {
    const now=matchTime()
    move(me,keys.has('ArrowRight')-keys.has('ArrowLeft'),keys.has('ArrowUp')-keys.has('ArrowDown'),dt)
    if (mode==='local') move(1,keys.has('KeyD')-keys.has('KeyA'),keys.has('KeyE')-keys.has('KeyQ'),dt)
    if (!remote && frozen===null) tick(m,now)
    // Let players begin holding the next stroke while the opponent is returning.
    if (!ui.showing() && canAct(m,m.turn) && (mode==='local' || m.turn===me) && m.press[m.turn]===null) {
      const down = keys.has(m.turn===me?'Space':'KeyW') || [...contacts.values()].some(c=>c.p===m.turn)
      if (down && (m.turn!==me || pressed===null)) charge(m.turn)
    }
    effects(now)
    if (replayStart!==null && time-replayStart>=2.1) showResults()
    const replay=replayStart===null?false:clamp((time-replayStart)/2.1,.001,1)
    const display=replay ? m.shot.start+m.shot.duration*replay*1.07 : now
    if(preview && now>=preview.until)preview=null
    const visual=preview?.game??m
    view=projectMatch(visual,me,aim,display,mode==='local',pressed,time,replay)
    if(remote&&!replay)smooth(view,visual,dt)
    ui.hud(m,mode,me,now,view,court,settings.motion)
  }
  court.draw(time,dt,view,!settings.motion)
  requestAnimationFrame(frame)
}
// Fetch the renderer alongside the menu, but give the browser a chance to
// paint and handle input before doing any WebGL work. Room invites and early
// Play clicks start only when the court can show the first serve.
async function prepareCourt() {
  const paint=new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
  const [{createCourt}]=await Promise.all([import('./world/scene.js'),paint])
  const ready=createCourt($('#court'))
  ready.customize(settings.arena,settings.gear)
  ready.draw(clock(),0,null,!settings.motion)
  court=ready
  previous=clock()
  requestAnimationFrame(frame)
}
prepareCourt().then(()=>{
  const play=pendingPlay
  pendingPlay=null
  play?.()
},error=>{
  console.error(error)
  loadError=error
  pendingPlay=null
  ui.courtError()
})
syncSettings()
function handleInvite() {
  const invite=location.hash.slice(1).toUpperCase()
  if (mode || remote || !/^[A-Z2-9]{6}$/.test(invite)) return
  // Leave the hash intact if the renderer fails so the invite can be retried.
  const clearInvite=()=>history.replaceState(null,'',location.pathname)
  const enter=()=>{clearInvite();join(invite)}
  if (court) enter()
  else waitForCourt(enter,clearInvite)
}
addEventListener('hashchange',handleInvite)
handleInvite()

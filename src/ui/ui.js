import {
  createElement, CircleHelp, Volume2, VolumeX, Settings, Play, Users, ChevronRight, Flame, X, Pointer,
  Crown, ChevronLeft, ChevronDown, MapPin, Check, Zap, Waves, Orbit, CloudRain, Rainbow, Lock, ThumbsUp, Laugh, Heart, Hand, Wind, Sunset, Building2, Ship, Mountain,
  Pause, Link2, Home, Copy, RotateCcw, Keyboard, Target, Timer, Trophy, Plus, LogOut,
} from 'lucide'
import { BOSSES, COURTS, EMOTES, RULES, sudden, size } from '../../shared/arcade.js'
import { GOAL } from '../../shared/court.js'
import { thumbY } from '../world/framing.js'

const icons = { CircleHelp,Volume2,VolumeX,Settings,Play,Users,ChevronRight,Flame,X,Pause,Pointer,
  Link2,Home,Copy,RotateCcw,Keyboard,Target,Timer,Trophy,Plus,LogOut,
  Crown,ChevronLeft,ChevronDown,MapPin,Check,Zap,Waves,Orbit,CloudRain,Rainbow,Lock,ThumbsUp,Laugh,Heart,Hand,Wind,Sunset,Building2,Ship,Mountain }
export const $ = s => document.querySelector(s)
export const icon = name => '<i data-icon="'+name+'"></i>'
const button = (act,label,symbol,main=false) =>
  '<button data-act="'+act+'" class="action'+(main?' primary':'')+'">'+icon(symbol)+'<b>'+label+'</b>'+icon('ChevronRight')+'</button>'
const modal = $('#modal')
export let touch = matchMedia('(pointer:coarse)').matches
export function setTouch(value) {
  touch=value
  $('#match').classList.toggle('touch',value)
}
const clock = () => performance.now()/1000
function refresh() {
  for (const slot of document.querySelectorAll('i[data-icon]')) {
    const name=slot.dataset.icon
    slot.replaceWith(createElement(icons[name],{'aria-hidden':true,'data-icon':name}))
  }
}
let back, messageUntil=0, bubbleUntil=0
export const showing = () => modal.open
export function dismiss() {
  modal.close()
  back = null
  document.activeElement?.blur()
}
export function goBack() { if (modal.open && back) back() }
modal.addEventListener('cancel',e=>{e.preventDefault();goBack()})
modal.addEventListener('click', e=>{
  const b=modal.getBoundingClientRect()
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) goBack()
})
export function panel(title, body, onClose = dismiss) {
  back = onClose
  modal.innerHTML = (back ? '<button class="close" aria-label="Close" data-act="back">'+icon('X')+'</button>':'')+
    '<h2 id="modal-title">'+title+'</h2>'+body
  refresh()
  if (!modal.open) modal.showModal()
}
export function updateMute(enabled) {
  const sound = $('[data-act=mute]')
  sound.innerHTML = icon(enabled?'Volume2':'VolumeX')
  sound.setAttribute('aria-label',enabled?'Mute sound':'Enable sound')
  refresh()
}
export function showHome(playing,shared=false) {
  dismiss()
  setTouch(touch)
  $('#match').classList.toggle('shared',shared)
  $('#timing').hidden=$('#thumb').hidden=$('#feedback').hidden=true
  $('#options').dataset.act = playing ? 'pause':'settings'
  $('#options').innerHTML = icon(playing?'Pause':'Settings')
  $('#options').setAttribute('aria-label',playing?'Pause':'Settings')
  document.body.classList.toggle('playing',playing)
  $('#home').inert = playing
  $('#match').hidden = !playing
  messageUntil=bubbleUntil=0
  $('#reactions').innerHTML=emotes()
  $('#finish').hidden=true
  $('#club').hidden=playing
  document.body.classList.remove('sudden','cinema')
  refresh()
}
export function settings(s) {
  const difficulties = ['Easy','Normal','Hard'].map((text,i)=>
    '<button data-act="level'+i+'" aria-pressed="'+(i===s.level)+'">'+text+'</button>').join('')
  const option = (act,key,label) => '<button class="toggle" aria-pressed="'+s[key]+'" data-act="'+act+'">'+label+'<span>'+(s[key]?'On':'Off')+'</span></button>'
  panel('Settings','<div class="label">CPU difficulty</div><div class="tabs">'+difficulties+'</div>'+
    option('audio','audio','Sound effects')+option('motion','motion','Motion effects'))
}
export function help() {
  const row = (sym, text) => '<div class="step">'+icon(sym)+'<p>'+text+'</p></div>'
  panel('How to play',row('Target',(touch?'Drag near the hand icon to aim from below your paddle.':'Move your mouse to aim on the far side.')+' Lines count. A red X means you’ll miss the table or hit the net.')+
    row('Keyboard',touch?'Hold your finger down to charge. Lift to serve.':'Hold <kbd>Space</kbd> to charge your shot. Release to serve.')+
    row('Timer','Your paddle tracks the ball. Release when the rings meet and turn gold. The timing window tightens as the rally builds.')+
    row('Wind','Flick sideways as you release for spin. Hold too long and your aim starts drifting.')+
    row('Flame','Three perfect returns in a row unleash a Supernova smash. Watch the gold ring in multiball.')+
    row('Trophy','First to <strong>'+GOAL+'</strong> points wins. Serve switches every two points.'))
}
export function multi(s,error='') {
  panel('Multiplayer',
    (error?'<p class="error">'+error+'</p>':'')+
    '<p class="room-rules">'+COURTS[s.arena]+' · '+RULES[s.rule][0]+'</p>'+
    button('create','Create room','Plus',true)+
    '<form id="join"><input name="room" type="text" maxlength="6" aria-label="Room code" placeholder="Room code" required pattern="[A-Za-z0-9]{6}" autocapitalize="characters" autocomplete="off" spellcheck="false"><button>Join</button></form>'+
    '<div class="divider">or</div>'+button('local','Same device','Users'))
  $('#join input').addEventListener('input',e=>{e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')})
}
export function waiting(code,cancel) {
  if (!code) return panel('Connecting','<div class="spinner"></div>',cancel)
  panel('Invite a friend','<div class="label">Room code</div><button data-act="code" class="code">'+code+icon('Copy')+'</button>'+
    button('copy','Copy link','Link2',true)+'<p id="wait" role="status">Waiting for player two…</p>',cancel)
}
export function disconnected(text) {
  panel(text,button('multi','Multiplayer','Users',true)+button('home','Main menu','Home'),null)
}
export function courtError() {
  panel('Court unavailable','<p>Check your connection and make sure WebGL is enabled.</p>'+
    button('reload','Reload game','RotateCcw',true))
}
export function pause(mode,onClose) {
  panel(mode === 'online'?'Leave match?':'Paused',
    (mode==='online'?'<p>Your opponent is still playing.</p>':'')+
    button('resume',mode === 'online'?'Keep playing':'Resume','Play',true)+
    button('home',mode === 'online'?'Leave match':'Main menu','LogOut'),onClose)
}
function emotes() {
  return EMOTES.map((word,i)=>'<button data-act="emote'+i+'" aria-label="'+word+'" title="'+word+'">'+
    icon(['ThumbsUp','Zap','Laugh','Heart'][i])+'</button>').join('')
}
const banter=[
  ['Think fast!','Can you go faster?','Too quick for me!'],
  ['Watch the corners.','Right on the line!','Nicely placed.'],
  ['Bring the heat!','That one had some fire!','Now we’re cooking!'],
  ['Mind the orbit.','Out of this world!','Perfect landing.'],
  ['Try to read my spin.','Fooled you!','You saw that coming!'],
]
export function bossLine(m) {
  if (m.boss===null) return
  const line=m.winner===null?0:m.winner===1?1:2
  $('#bubble').textContent=BOSSES[m.boss].name+' · '+banter[m.boss][line]
  bubbleUntil=clock()+(line?1.23:2.35)
}
export function reaction(from,i) {
  const msg=from+' · '+EMOTES[i]
  $('#bubble').textContent=msg
  if ($('#end-emoji')) $('#end-emoji').textContent=msg
  bubbleUntil=clock()+1.65
}
export function series(r) {
  if (!r) return ''
  const label=r.streak>0?'win':'loss'
  return r.wins+'W · '+r.losses+'L · '+Math.abs(r.streak)+' '+label+' streak'
}
export function end(game,me,mode,track,profile,status='') {
  const win=game.winner===me
  const title=mode==='local'?'P'+(game.winner+1)+' wins!':win?'You win!':'Defeat'
  const boss=game.boss
  const duel=profile.rivalries[track.duel]
  const next=win && boss!==null && boss<BOSSES.length-1
  const score=game.score[me]+' <em>–</em> '+game.score[1-me]
  const awards=track.awards.map(a=>'<small>'+a+'</small>').join('')
  panel(title,'<div class="result">'+score+'</div>'+
    (game.shot?.fault?'<p class="series">Last shot · '+game.shot.fault+'</p>':'')+
    '<p class="result-data">Best rally <strong>'+game.best+'</strong> · Top shot <strong>'+game.stats[me].fastest+' km/h</strong></p>'+
    (duel?'<div class="series">'+(mode==='local'?'P1 · ':'')+series(duel)+'</div>':'')+
    (mode==='online'?'<div class="emotes">'+emotes()+'</div><span id="end-emoji" role="status"></span>':'')+
    (boss!==null?'<p class="series">'+BOSSES[boss].name+' · '+profile.beat.length+'/5 bosses beaten</p>':'')+
    (awards?'<div class="awards">'+awards+'</div>':'')+
    (status?'<p class="status">'+status+'</p>':'')+
    (next?button('boss'+(boss+1),'Next boss','Crown',true):'')+
    (status.startsWith('Waiting')?'':button('replay',mode==='online'?'Rematch':'Play again','RotateCcw',!next))+
    button('home','Main menu','Home'),null)
}
export function hitFeedback(hit,shot,local) {
  const title=shot.super?'Supernova!':hit.perfect?'Perfect!':Math.abs(shot.spin)>.32?'Curve!':''
  const ms=hit.timingMs
  if (!title && ms===undefined) return
  const detail=ms===undefined?'':ms===0?'On time':Math.abs(ms)+' ms '+(ms<0?'early':'late')
  text('#feedback span',title)
  text('#feedback small',detail && (local?'P'+(hit.p+1)+' · ':'')+detail)
  messageUntil=clock()+(title?.72:.62)
}
const timing=$('#timing')
function showTiming(info,court,motion) {
  timing.hidden=!info
  if (!info) return
  const {x,y}=court.project(info)
  timing.style.transform='translate3d('+x+'px,'+y+'px,0)'+(info.z<0?' scale(.68)':'')
  if (timing.dataset.grade!==info.grade) timing.dataset.grade=info.grade
  timing.style.opacity=motion?info.opacity:1
  // With motion disabled, keep the mark still and signal the window by color.
  timing.firstElementChild.hidden=!motion
  if (motion) timing.firstElementChild.style.transform='scale('+info.scale+')'
}
const text = (sel,value) => {
  const el = $(sel)
  if (el.textContent!==String(value)) el.textContent = value
}
function guide(value) {
  const el = $('#guidance')
  if (el.dataset.value===value) return
  el.innerHTML = value
  el.dataset.value = value
}
const tips={Wide:'Aim inside the lines',Long:'Aim shorter',Net:'Aim deeper'}
export function hud(m, mode, me, now, view, court, motion) {
  const local = mode==='local'
  const own = m.turn===me || local
  const serving = m.phase==='serve'
  const onTime = !!view.timing && view.timing.grade!=='early'
  const error = m.miss?.reason
  const fault=m.shot?.fault
  const risk=view.target?.fault
  const waiting = !own || m.miss || fault
  const player = local ? 'P'+(m.turn+1)+' · ':''
  const opponent = BOSSES[m.boss]?.name ?? (mode==='cpu'?'CPU':'Rival')
  const power = view.pose[m.turn===me ? 0:1].power
  const key = '<kbd>'+(local && m.turn===1?'W':'Space')+'</kbd>'
  const ending = ['point','over'].includes(m.phase)
  showTiming(view.timing,court,motion)
  const thumb=$('#thumb')
  thumb.hidden=!(touch && own && serving && !power)
  if (!thumb.hidden) {
    const far=local && m.turn===1
    const y=thumbY(innerWidth,innerHeight)
    thumb.style.top=(far?1-y:y)*100+'%'
    thumb.classList.toggle('far',far)
  }
  text('#p1',local?'P1':'You')
  text('#p2',local?'P2':opponent)
  text('#score1',m.score[me])
  text('#score2',m.score[1-me])
  text('#rally',m.rally>=2?'Rally  '+m.rally:'First to '+GOAL)
  $('#rally').classList.toggle('hot',m.rally>=5)
  $('#recap').hidden = m.phase!=='point'
  $('#feedback').hidden = ending || !!fault || clock()>messageUntil
  $('#bubble').hidden=clock()>=bubbleUntil || !!view.replay
  $('#reactions').hidden=mode!=='online' || !['point','serve'].includes(m.phase)
  $('#finish').hidden=!view.replay
  if (view.replay) text('#finish strong',fault?'Match point · '+fault:'Match point')
  $('#telemetry').hidden=!!view.replay
  document.body.classList.toggle('cinema',!!view.replay)
  document.body.classList.toggle('sudden',sudden(m) || (ending && m.score.includes(4) && m.phase==='over'))
  const chain=local?m.turn:me
  text('#chain span',local?'P'+(chain+1):'Combo')
  const filled=m.lastHit?.special && m.lastHit.p===chain ? 3 : m.combo[chain]
  const dots=$('#chain').children
  for (let i=1;i<=3;i++) dots[i].classList.toggle('lit',i<=filled)
  text('#pace',m.lastHit?m.lastHit.speed+' km/h':COURTS[m.arena])
  const note=m.extra.length?'3 balls · tap each':m.rule>=2?'Size '+Math.round(size(m)*100)+'%':''
  $('#twist').hidden=!(note||sudden(m))
  text('#twist',sudden(m)?'Sudden death':note)
  $('#power').hidden = ending || Boolean(waiting)
  $('#guidance').hidden = ending && !(fault && m.phase==='point')
  $('#guidance').classList.toggle('now',onTime)
  $('#guidance').classList.toggle('warning',!!risk)
  if (ending) {
    const label = local?'P'+(m.winner+1)+' scores!':m.winner===me?'Your point!':error
    text('#recap',fault?fault+'!':label)
    if (fault) guide(local || m.winner===me ? label : opponent+' scores!')
    return
  }
  $('#power span').style.transform = 'scaleX('+power+')'
  $('#power').classList.toggle('full',power>=.99)
  $('#power').classList.toggle('overheated',view.overcharge)
  if (fault) guide(fault+'!')
  else if (error) guide(player+error+(m.miss.timingMs===undefined?'':' · '+Math.abs(m.miss.timingMs)+' ms'))
  else if (!own) guide(opponent+(serving?' to serve':' to return'))
  else if (risk) guide(player+risk+' · '+tips[risk]+(onTime?' now!':''))
  else if (onTime) guide(player+(power?'Release!':(touch?'Tap!':'Tap '+key)))
  else if (view.overcharge) guide(player+'Overcharged! Release now')
  else if (power && serving) guide(player+'Release to serve')
  else if (power) guide(player+(motion?'Release when the rings meet':'Release on the gold flash'))
  else {
    const aim = touch?'Drag to aim':local && m.turn===1?'A/D to aim, Q/E for depth':'Mouse to aim'
    const help = touch?'Hold to charge':'Hold '+key+' to charge'
    guide(player+(serving ? aim+' · ':'') + help)
  }
}

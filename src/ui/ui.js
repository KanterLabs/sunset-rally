import {
  createIcons, CircleHelp, Volume2, VolumeX, Settings, Play, Users, ChevronRight, Flame, X,
  Pause, Link2, Home, Copy, RotateCcw, Keyboard, Target, Timer, Trophy, Plus, LogOut,
} from 'lucide'
import { GOAL } from '../../shared/court.js'
import { cue } from '../game.js'

const icons = { CircleHelp,Volume2,VolumeX,Settings,Play,Users,ChevronRight,Flame,X,Pause,
  Link2,Home,Copy,RotateCcw,Keyboard,Target,Timer,Trophy,Plus,LogOut }
export const $ = s => document.querySelector(s)
const icon = name => '<i data-icon="'+name+'"></i>'
const button = (act,label,symbol,main=false) =>
  '<button data-act="'+act+'" class="action'+(main?' primary':'')+'">'+icon(symbol)+'<b>'+label+'</b>'+icon('ChevronRight')+'</button>'
const modal = $('#modal')
const touch = matchMedia('(pointer:coarse)').matches
const clock = () => performance.now()/1000
const refresh = () => createIcons({icons, nameAttr:'data-icon'})
let back, messageUntil = 0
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
function panel(title, body, onClose = dismiss) {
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
export function setBest(value) {
  $('#best').hidden = !value
  $('#best span').textContent = value
}
export function showHome(playing) {
  dismiss()
  $('#options').dataset.act = playing ? 'pause':'settings'
  $('#options').innerHTML = icon(playing?'Pause':'Settings')
  $('#options').setAttribute('aria-label',playing?'Pause':'Settings')
  document.body.classList.toggle('playing',playing)
  $('#home').inert = playing
  $('#match').hidden = !playing
  messageUntil = 0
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
  panel('How to play',row('Target',touch?'Drag to aim the yellow target. Your paddle tracks the ball.':'Move your mouse to aim on the far side. Your paddle tracks the ball.')+
    row('Keyboard',touch?'Hold your finger down to charge. Lift to serve.':'Hold <kbd>Space</kbd> to charge your shot. Release to serve.')+
    row('Timer','Release as the ball reaches your paddle. Time it just right for a perfect shot.')+
    row('Trophy','First to <strong>'+GOAL+'</strong> points wins. Serve switches every two points.'))
}
export function multi(error='') {
  panel('Multiplayer',
    (error?'<p class="error">'+error+'</p>':'')+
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
export function pause(mode,onClose) {
  panel(mode === 'online'?'Leave match?':'Paused',
    (mode==='online'?'<p>Your opponent is still playing.</p>':'')+
    button('resume',mode === 'online'?'Keep playing':'Resume','Play',true)+
    button('home',mode === 'online'?'Leave match':'Main menu','LogOut'),onClose)
}
export function end(game, me, mode, status = '') {
  const win = game.winner===me
  const title = mode==='local'?'P'+(game.winner+1)+' wins!':win?'You win!':'Defeat'
  panel(title,'<div class="result">'+game.score[me]+' <em>–</em> '+game.score[1-me]+'</div>'+
    '<p>Best rally <strong>'+game.best+'</strong></p>'+
    (status?'<p class="status">'+status+'</p>':'')+
    (status.startsWith('Waiting')?'':button('replay',mode==='online'?'Rematch':'Play again','RotateCcw',true))+
    button('home','Main menu','Home'),null)
}
export function praise() { messageUntil = clock()+.54 }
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
export function hud(m, mode, me, now, view) {
  const local = mode==='local'
  const own = m.turn===me || local
  const serving = m.phase==='serve'
  const onTime = own && cue(m,now)
  const error = m.miss?.reason
  const waiting = !own || m.miss
  const player = local ? 'P'+(m.turn+1)+' · ':''
  const opponent = mode==='cpu'?'CPU':'Rival'
  const power = view.pose[m.turn===me ? 0:1].power
  const key = '<kbd>'+(local && m.turn===1?'W':'Space')+'</kbd>'
  const ending = ['point','over'].includes(m.phase)
  text('#p1',local?'P1':'You')
  text('#p2',local?'P2':opponent)
  text('#score1',m.score[me])
  text('#score2',m.score[1-me])
  text('#rally',m.rally>=2?'Rally  '+m.rally:'First to '+GOAL)
  $('#rally').classList.toggle('hot',m.rally>=5)
  $('#recap').hidden = m.phase!=='point'
  $('#feedback').hidden = ending || clock()>messageUntil
  text('#feedback','Perfect!')
  $('#power').hidden = ending || Boolean(waiting)
  $('#guidance').hidden = ending
  if (ending) {
    const label = local?'P'+(m.winner+1)+' scores!':m.winner===me?'Your point!':error
    text('#recap',label)
    return
  }
  $('#power span').style.transform = 'scaleX('+power+')'
  $('#power').classList.toggle('full',power>=.99)
  $('#guidance').classList.toggle('now',onTime)
  if (error) guide(player+error)
  else if (!own) guide(opponent+(serving?' to serve':' to return'))
  else if (onTime) guide(player+(power?'Release!':(touch?'Tap!':'Tap '+key)))
  else if (power && serving) guide(player+'Release to serve')
  else if (power) guide(player+'Release at contact')
  else {
    const aim = touch?'Drag to aim':local && m.turn===1?'A/D to aim':'Mouse to aim'
    const help = touch?'Hold to charge':'Hold '+key+' to charge'
    guide(player+(serving ? aim+' · ':'') + help)
  }
}

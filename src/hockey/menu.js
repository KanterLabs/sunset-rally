import {createIcons,Pause,Play,Volume2,VolumeX,UsersRound,Settings,Copy,CircleHelp,
  ChevronRight,ChevronLeft,Globe,Link2,RotateCcw,X,House} from 'lucide'
import { audio,sound,unlock } from '../sound.js'

export const $=s=>document.querySelector(s)
const dialog=$('dialog')
let cancel
const icons={Pause,Play,Volume2,VolumeX,UsersRound,Settings,Copy,CircleHelp,ChevronRight,
  ChevronLeft,Globe,Link2,RotateCcw,X,House}
const icon=name=>'<i data-i="'+name+'"></i>'
function refresh(){createIcons({icons,nameAttr:'data-i'})}
const action=(id,label,glyph,primary=false)=>'<button id="'+id+'" class="action'+(primary?' hot':'')+'">'+icon(glyph)+label+'</button>'
export const open=()=>dialog.open
export function dismiss(){
  if(dialog.open)dialog.close()
  document.activeElement?.blur()
  cancel=null
}
function back(){cancel?.()}
function panel(title,body,onClose=dismiss) {
  cancel=onClose
  dialog.innerHTML='<button class="close" aria-label="Close">'+icon('X')+'</button><h2 id="dialog-title">'+title+'</h2>'+body
  $('.close').onclick=back
  refresh()
  if(!dialog.open)dialog.showModal()
  else $('.close').focus()
}
function read(key) {
  try {return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
}
export const settings={level:1,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
  vibrate:true,wins:0,games:0,best:0,...read('hockey-v1')}
export function save(){
  try {localStorage.setItem('hockey-v1',JSON.stringify(settings))} catch {}
}
export function result(game,mode,again,home) {
  const win=game.score[0]>game.score[1]
  const title=mode==='local'?(win?'Blue wins!':'Pink wins!'):(win?'You win!':'You lost')
  panel(title,'<div class="scores"><span>'+game.score[0]+'</span>–<span>'+game.score[1]+'</span></div>'+
    '<div class="summary"><div><b>'+game.best+'</b>Best rally</div><div><b>'+settings.wins+'</b>Total wins</div><div><b>'+settings.games+'</b>Matches</div></div>'+
    '<p class="detail" id="vote"></p>'+action('again',mode==='online'?'Rematch':'Play again','RotateCcw',true)+action('home-btn','Main menu','House'),home)
  $('#again').onclick=again
  $('#home-btn').onclick=home
}
export function pauseMenu(online,resume,home) {
  panel(online?'Leave game?':'Paused',online?'<p>The match keeps running while this is open.</p>':'',
    resume)
  dialog.insertAdjacentHTML('beforeend',action('resume','Resume','Play',true)+action('home-btn',online?'Leave match':'Main menu','House'))
  $('#resume').onclick=resume
  $('#home-btn').onclick=home
  refresh()
}
export function connectPanel(home) {
  panel('Connecting…','<p>Opening your room</p>',home)
}
export function lost(reason) {
  panel(reason==='left'?'Friend left':'Disconnected','<p>The room closed. Start a new game to play again.</p>'+action('retry','Multiplayer','UsersRound',true))
  $('#retry').onclick=()=>multi()
}
export function invite(code,home) {
  panel('Room ready','<p>Send the link or room code to a friend.</p><button id="code">'+code+icon('Copy')+'</button>'+
    action('copy','Copy invite link','Link2',true)+'<p id="copy-result" role="status"></p><p class="detail">Waiting for a second player…</p>',home)
  async function copy(link) {
    const text=link?location.origin+location.pathname+'#'+code:code
    const output=$('#copy-result')
    try {await navigator.clipboard.writeText(text);output.textContent=link?'Link copied!':'Code copied!'}
    catch {output.textContent=text;getSelection()?.selectAllChildren(output)}
  }
  $('#code').onclick=()=>copy(false)
  $('#copy').onclick=()=>copy(true)
}
function options(){
  const toggle=(label,key)=>'<button class="setting" id="'+key+'" aria-pressed="'+settings[key]+'">'+label+'<span>'+(settings[key]?'On':'Off')+'</span></button>'
  panel('Settings',toggle('Motion effects','motion')+(navigator.vibrate?toggle('Vibration','vibrate'):'')+
    '<p class="detail">Best rally · '+Number(settings.best)+' hits<br>Matches won · '+Number(settings.wins)+' of '+Number(settings.games)+'</p>')
  for(const btn of dialog.querySelectorAll('.setting'))btn.onclick=()=>{
    settings[btn.id]=!settings[btn.id]
    btn.setAttribute('aria-pressed',settings[btn.id])
    btn.querySelector('span').textContent=settings[btn.id]?'On':'Off'
    if(btn.id==='vibrate'&&settings.vibrate)navigator.vibrate(20)
    save()
  }
}
function help(){
  panel('How to play',
    '<p><b>First to 7.</b> You’re blue. Guard the bottom goal in portrait or the left goal in landscape.</p>'+
    '<p><b>Move to hit.</b> Move your mouse, use the arrows or drag anywhere on your half. Your mallet stays ahead of your finger.</p>'+
    '<p><b>Charge a slam.</b> Hold the mouse, Space or your touch. Hit when the ring turns gold, or release just before contact. The ring refills after a slam.</p>'+
    '<p><b>Bank it.</b> Strike off-center for angles. A shot off the side rail can slip behind a defender.</p>'+
    '<p><b>Same device.</b> Pink uses WASD and left Shift, or a second finger on their half. Esc pauses offline.</p>')
}
let muted=read('arcade-audio').muted??(read('sunset-v1').audio===false)
function setSound(){
  audio(!muted)
  $('#sound').innerHTML=icon(muted?'VolumeX':'Volume2')
  $('#sound').ariaLabel=muted?'Enable sound':'Mute sound'
  refresh()
}
let startGame,join
export function multi(message=''){
  panel('Multiplayer',action('create','Create room','Globe',true)+
    '<p class="detail">Have a room code?</p><form class="field"><input maxlength="6" placeholder="Room code" aria-label="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="action">Join</button></form>'+
    '<p id="warning" role="status"></p><p class="detail">Playing side by side?</p>'+action('local','Same device','UsersRound'))
  $('#warning').textContent=message
  $('#create').onclick=()=>join()
  $('form').onsubmit=e=>{
    e.preventDefault()
    const code=$('input').value.trim().toUpperCase()
    if(!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {$('#warning').textContent='Enter a six-character room code.';return}
    join(code)
  }
  $('#local').onclick=()=>startGame('local')
}
export function wire(start,connect,pause) {
  startGame=start;join=connect
  document.addEventListener('click',e=>{
    if(e.target.closest('button')){unlock();sound('click')}
  },true)
  dialog.addEventListener('cancel',e=>{e.preventDefault();back()})
  $('#pause').onclick=pause
  $('#solo').onclick=()=>start('cpu')
  $('#multi').onclick=()=>multi()
  $('#help').onclick=help
  $('#options').onclick=options
  $('#sound').onclick=()=>{
    muted=!muted;setSound()
    try {
      localStorage.setItem('arcade-audio',JSON.stringify({muted}))
      localStorage.setItem('sunset-v1',JSON.stringify({...read('sunset-v1'),audio:!muted}))
    }catch{}
    if(!muted)sound('click')
  }
  const levels=document.querySelectorAll('[data-level]')
  const select=n=>levels.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.level)===n))
  select(settings.level)
  levels.forEach(b=>b.onclick=()=>{
    settings.level=Number(b.dataset.level)
    select(settings.level);save()
  })
  setSound()
}

import { createIcons,Trophy,Volume2,VolumeX,Maximize,Minimize,Play,UsersRound,Gamepad2,X } from 'lucide'
import { night } from './night.js'
const $=s=>document.querySelector(s)
const draw=()=>night($('#night'))
draw()
addEventListener('resize',draw)
function read(key) {
  try {return JSON.parse(localStorage.getItem(key))||{}} catch {return {}}
}
let muted=read('arcade-audio').muted??(read('sunset-v1').audio===false),context
function blip(hz) {
  if(muted || !window.AudioContext) return
  context??=new AudioContext()
  const tone=context.createOscillator(),volume=context.createGain(),t=context.currentTime
  tone.type='triangle'
  tone.frequency.setValueAtTime(hz,t)
  tone.frequency.setValueAtTime(hz*1.5,t+.062)
  volume.gain.setValueAtTime(.1,t)
  volume.gain.exponentialRampToValueAtTime(.0001,t+.21)
  tone.connect(volume).connect(context.destination)
  tone.start();tone.stop(t+.23)
}
function controls() {
  for(const [id,text,icon] of [['sound',muted?'Enable sound':'Mute sound',muted?'VolumeX':'Volume2'],
    ['expand',document.fullscreenElement?'Exit full screen':'Full screen',document.fullscreenElement?'Minimize':'Maximize']]) {
    const btn=$('#'+id)
    btn.title=text;btn.ariaLabel=text
    btn.innerHTML='<i data-i="'+icon+'"></i>'
  }
  createIcons({icons:{Trophy,Volume2,VolumeX,Maximize,Minimize,Play,UsersRound,Gamepad2,X},nameAttr:'data-i'})
}
controls()
addEventListener('pageshow',()=>{
  muted=read('arcade-audio').muted??(read('sunset-v1').audio===false)
  controls()
})
$('#expand').hidden=!document.fullscreenEnabled
document.addEventListener('fullscreenchange',controls)
$('#expand').onclick=async()=>{
  try {
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {$('#expand').hidden=true}
}
$('#sound').onclick=()=>{
  muted=!muted;controls()
  try {
    localStorage.setItem('arcade-audio',JSON.stringify({muted}))
    localStorage.setItem('sunset-v1',JSON.stringify({...read('sunset-v1'),audio:!muted}))
  } catch {}
  blip(550)
}
$('#records').onclick=()=>{
  blip(420)
  $('#stats').innerHTML=[['Sunset Rally','sunset-v1'],['Air Hockey','hockey-v1'],['Crazy Eights','eights-v1']].map(([game,key])=>{
    const {games,wins,best}=read(key)
    return '<section data-record="'+key+'"><b>'+game+'</b><div>'+
      [['Games',games],['Wins',wins],[key==='eights-v1'?'Best streak':'Best rally',best]].map(([label,n])=>'<span>'+label+'<strong>'+ (Number(n)||0)+'</strong></span>').join('')+
      '</div></section>'
  }).join('')
  $('dialog').showModal()
}
$('.close').onclick=()=>$('dialog').close()
$('dialog').onclick=e=>{if(e.target===$('dialog')) $('dialog').close()}
const choices=[...document.querySelectorAll('nav a')]
addEventListener('keydown',e=>{
  if($('dialog').open || e.metaKey || e.altKey || e.ctrlKey || !e.key.startsWith('Arrow'))return
  e.preventDefault()
  const direction=['ArrowRight','ArrowDown'].includes(e.key)?1:-1
  const current=choices.indexOf(document.activeElement)
  const i=current<0?(direction>0?1:0):(current+direction+choices.length)%choices.length
  choices[i].focus(); blip(i?560:440)
})
choices.forEach((a,i)=>a.addEventListener('pointerdown',()=>blip(i?560:440)))

import { createIcons,Play,UsersRound,ChevronRight,ChevronLeft,Menu,Trophy,CircleHelp,
  Link2,House,X,Globe,RotateCcw,Shuffle } from 'lucide'
import { SUITS,deal,play,handFor,choose,rank,MAX_SEATS } from '../../shared/eights.js'
import { connect } from '../online.js'
import { paint,pet,pip } from './table.js'
import zeus from './zeus.svg'

const $=s=>document.querySelector(s)
const icons={Play,UsersRound,ChevronRight,ChevronLeft,Menu,Trophy,CircleHelp,Link2,House,X,Globe,RotateCcw,Shuffle}
const refresh=()=>createIcons({icons,nameAttr:'data-i'})
const panel=$('#panel')
const art='<img class="portrait" src="'+zeus+'" alt="Zeus">'
const key='eights-v1'
let stats={}
try { stats=JSON.parse(localStorage.getItem(key))||{} }catch{}
stats=Object.fromEntries(['games','wins','streak','best'].map(k=>[k,Number(stats[k])||0]))
let mode,game,view,room,cancel,timer,pending=false
function action(id,title,icon,primary=false) {
  return '<button id="'+id+'" class="action'+(primary?' primary':'')+'"><i data-i="'+icon+'"></i>'+title+'</button>'
}
function dismiss() {
  cancel=null
  if(panel.open)panel.close()
}
function modal(title,html,onClose=dismiss) {
  cancel=onClose
  panel.innerHTML=(onClose?'<button class="icon close" aria-label="Close"><i data-i="X"></i></button>':'')+
    '<h2 id="title">'+title+'</h2>'+html
  if(onClose)panel.querySelector('.close').onclick=onClose
  refresh()
  if(!panel.open)panel.showModal()
}
panel.oncancel=e=>{e.preventDefault();cancel?.()}
function summary() {
  return '<div class="summary">'+[['Games',stats.games],['Wins',stats.wins],['Best streak',stats.best]]
    .map(([label,n])=>'<span><b>'+n+'</b>'+label+'</span>').join('')+'</div>'
}
function help() {
  modal('How to play','<div class="help">'+
    '<p><b>Empty your hand first.</b> Two players get seven cards each. Larger tables get five each. Play one raised card matching the last card’s suit or rank. If you can’t match, draw one. Play it if it fits, otherwise the turn passes.</p>'+
    '<p><b>8 · Wild</b><br>Play Zeus on any card and choose the next suit.</p>'+
    '<p><b>2 · Draw two</b><br>The next player draws two cards and loses a turn.</p>'+
    '<p><b>J · Bunny hop</b><br>Skip the next player. With two players, go again.</p>'+
    '<p>Use the arrow keys and Enter, or tap a card. Press D to draw.</p></div>'+action('ok','Got it','Play',true))
  $('#ok').onclick=dismiss
}
function showTable(playing) {
  $('#home').hidden=$('#arcade').hidden=playing
  $('#table').hidden=$('#leave').hidden=!playing
  document.body.classList.toggle('playing',playing)
}
function home() {
  clearTimeout(timer)
  room?.close()
  room=mode=game=view=null
  pending=false
  dismiss()
  showTable(false)
  $('#hand').replaceChildren()
  $('#table').classList.remove('covered')
}
function leave() {
  const group=room&&view.bots.filter(bot=>!bot).length>2
  modal('Leave this hand?',(room?'<p>'+(group?'Zeus will finish your hand.':'Leaving closes this room.')+'</p>':'')+
    action('resume','Keep playing','Play',true)+action('quit','Main menu','House'))
  $('#resume').onclick=dismiss
  $('#quit').onclick=home
}
function record() {
  stats.games++
  const won=view.winner===(mode==='local'?0:view.side)
  if(won)stats.wins++
  stats.streak=won?stats.streak+1:0
  stats.best=Math.max(stats.best,stats.streak)
  try{localStorage.setItem(key,JSON.stringify(stats))}catch{}
}
function result(){
  const {winner,side,votes=[]}=view
  const title=winner===-1?'It’s a tie!':mode==='local'?'Player '+(winner+1)+' wins!':
    winner===side?'You win!':view.bots?.[winner]?'Zeus wins!':
    view.counts.length>2?'Player '+(winner+1)+' wins!':room?'Friend wins!':'Zeus wins!'
  const mine=votes.includes(side)
  const voters=view.bots?.filter(bot=>!bot).length
  const note=voters>2?votes.length+' of '+voters+' ready for a rematch':
    mine?'Waiting for your friend…':votes.length?'Your friend wants a rematch!':''
  modal(title,art+summary()+'<p id="vote" role="status">'+note+'</p>'+
    action('again',room?'Rematch':'Deal again','RotateCcw',true)+action('quit','Main menu','House'),home)
  $('#again').disabled=mine
  $('#again').onclick=()=>{
    if(room)submit({type:'rematch'})
    else start(mode,view.round+1,view.counts.length)
  }
  $('#quit').onclick=home
}
function display(next) {
  const previous=view
  const fresh=!view||view.round!==next.round
  pending=false
  view=next
  if(fresh){dismiss();showTable(true)}
  paint(view,mode,previous)
  if(view.winner!==null) {
    if(fresh||previous.winner===null)record()
    if(!fresh&&previous.winner!==null)result()
    else {
      clearTimeout(timer)
      timer=setTimeout(result,530)
    }
    return
  }
  if(mode==='cpu'&&view.turn===1) {
    clearTimeout(timer)
    const respond=()=>{
      if(panel.open){timer=setTimeout(respond,250);return}
      play(game,1,choose(handFor(game,1)))
      display(handFor(game,0))
    }
    timer=setTimeout(respond,800+Math.random()*460)
  }
}
function passDevice() {
  // Remove the old hand before revealing the pass screen. Don't put the
  // next player's cards in the DOM until that player taps to reveal them.
  $('#table').classList.add('covered')
  $('#hand').replaceChildren()
  modal('Player '+(game.turn+1),art+'<p>Pass the device. Your hand is hidden.</p>'+
    action('reveal','Show my cards','Play',true)+action('quit','End game','House'),null)
  $('#reveal').onclick=()=>{
    dismiss()
    display(handFor(game,game.turn))
  }
  $('#quit').onclick=home
}
function start(which,round=1,size=2) {
  mode=which
  game=deal(round,undefined,size)
  dismiss()
  showTable(true)
  if(mode==='local')passDevice()
  else display(handFor(game,0))
}
function submit(move) {
  if(!view||pending||room?.paused)return
  const {round,seq,side}=view
  const payload={round,seq,...move}
  if(room){
    pending=room.send(move.type,payload)
    return
  }
  if(!play(game,side,payload))return
  if(mode==='local'&&game.turn!==side&&game.winner===null)return passDevice()
  display(handFor(game,side))
}
function select(card) {
  if(pending||room?.paused||!view||view.turn!==view.side)return
  if(rank(card)!==8||view.hand.length===1)return submit({type:'play',card})
  modal('Choose a suit','<div class="suits">'+SUITS.map((s,i)=>
    '<button class="ink'+i+'" data-suit="'+i+'">'+pip(i)+s+'</button>').join('')+'</div>')
  panel.querySelectorAll('[data-suit]').forEach(btn=>btn.onclick=()=>{
    dismiss()
    submit({type:'play',card,choice:Number(btn.dataset.suit)})
  })
}
function multi(message='') {
  modal('Multiplayer',action('create','Create room','Globe',true)+
    '<p>Have a room code?</p><form class="row"><input maxlength="6" aria-label="Room code" placeholder="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button>Join</button></form>'+
    '<p id="warning" role="status"></p><p>Sharing a screen?</p>'+action('local','Pass &amp; play','Shuffle'))
  $('#warning').textContent=message
  $('#create').onclick=()=>join()
  $('#local').onclick=()=>{
    modal('Pass &amp; play','<p>How many people are sharing this device?</p>'+
      '<div id="sizes">'+Array.from({length:MAX_SEATS-1},(_,i)=>'<button data-size="'+(i+2)+'">'+(i+2)+'</button>').join('')+'</div>'+
      '<p>Pass the device after your turn. Each hand stays hidden until the next player is ready.</p>',()=>multi())
    for(const btn of panel.querySelectorAll('[data-size]'))btn.onclick=()=>start('local',1,Number(btn.dataset.size))
  }
  panel.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const code=panel.querySelector('input').value.trim().toUpperCase()
    if(/^[A-HJ-NP-Z2-9]{6}$/.test(code))join(code)
    else $('#warning').textContent='Enter the six-character room code.'
  }
}
function lobby({code,side,seats}) {
  const host=side===0
  const count=seats.length
  const ready=count>=2&&seats.every(Boolean)
  const seatsHTML=Array.from({length:MAX_SEATS},(_,i)=>{
    const label=i===side?'You':i<count?seats[i]?'P'+(i+1):'Away':'–'
    return '<span class="'+(i===side?'me':i<count?'in':'')+'">'+label+'</span>'
  }).join('')
  modal(host?'Your room':'Room joined','<p>Share the link or code to invite players.</p><b id="code">'+code+'</b>'+
    '<p id="players" role="status">'+count+' of '+MAX_SEATS+' players · You’re P'+(side+1)+'</p><div id="seats">'+seatsHTML+'</div>'+
    action('copy','Copy invite link','Link2')+'<p id="invite" role="status"></p>'+
    (host?action('deal',ready?'Deal cards':'Waiting for players','Play',true):'<p>Waiting for the host to deal…</p>'),home)
  if(host){
    $('#deal').disabled=!ready
    $('#deal').onclick=()=>room.send('deal')
  }
  $('#copy').onclick=async()=>{
    const url=location.origin+location.pathname+'#'+code
    const label=$('#invite')
    try{await navigator.clipboard.writeText(url);label.textContent='Link copied!'}
    catch{label.textContent=url;getSelection()?.selectAllChildren(label)}
  }
}
function join(code) {
  mode='online'
  modal('Connecting…','<p>Opening the card table</p>',home)
  room=connect(code?'join':'create',code,{},data=>{
    switch(data.type) {
      case 'created':lobby(data);break
      case 'state':display(data);break
      case 'unavailable':home();multi('That room is full, already playing, or closed.');break
      case 'left':case 'disconnected':
        home()
        modal(data.type==='left'?'Friend left':'Disconnected','<p>The room closed.</p>'+action('retry','Multiplayer','UsersRound',true))
        $('#retry').onclick=()=>multi()
        break
    }
  },home,'/eights')
}
function invitation() {
  const code=location.hash.slice(1).toUpperCase()
  if(mode||!/^[A-HJ-NP-Z2-9]{6}$/.test(code))return
  history.replaceState(null,'',location.pathname)
  join(code)
}
$('#hand').onclick=e=>{
  const card=e.target.closest('button:enabled')
  if(card)select(Number(card.dataset.card))
}
$('#draw').onclick=()=>submit({type:'draw'})
$('#solo').onclick=()=>start('cpu')
$('#multi').onclick=()=>multi()
$('#rules').onclick=$('#learn').onclick=help
$('#records').onclick=()=>modal('My records',summary()+'<p>Saved here · Player 1 in pass &amp; play</p>')
$('#leave').onclick=leave
for(const id of ['#mascot','#pet'])$(id).onclick=e=>pet(e.currentTarget)
addEventListener('keydown',e=>{
  if(!view||panel.open||room?.paused||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.key==='Escape'){e.preventDefault();leave();return}
  if(e.code==='KeyD'&&!e.repeat)$('#draw').click()
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault()
  const cards=Array.from(document.querySelectorAll('#hand button:enabled,#draw:enabled'))
  const i=cards.indexOf(document.activeElement)
  const next=e.key==='ArrowRight'?i+1:(i<0?cards.length:i)-1
  if(cards.length)cards[(next+cards.length)%cards.length].focus()
})
addEventListener('pagehide',()=>{if(room)home()})
addEventListener('hashchange',invitation)
refresh()
invitation()

import {match,step,move,DT,WIN,target,clamp} from '../../shared/hockey.js'
import {sound,unlock} from '../sound.js'
import {connect} from '../online.js'
import {resize,draw,layout,burst,setSprites,resetFX} from './rink.js'
import {controls} from './input.js'
import * as menu from './menu.js'

const {$,settings}=menu
let game,mode,paused=false,finished=false,remote=null,seat=0,round=0,previous=0,acc=0
let lastEvent=0,until=0,received=0,lastSent=0,priorInput='',vote='',pending=null
let demo=match(1)
const playing=()=>!!game && !paused && !menu.open() && !finished
const input=controls(playing,()=>mode==='local',unlock)
const touch=matchMedia('(pointer:coarse)').matches
function names(){
  const pair=mode==='local'?['Blue','Pink']:['You',mode==='cpu'?'CPU':'Rival']
  $('.blue span').textContent=pair[0]
  $('.pink span').textContent=pair[1]
}
function reset(){
  acc=lastEvent=until=0
  previous=performance.now()
  priorInput=vote=''
  paused=finished=false
  clearTimeout(pending)
  input.reset();resetFX()
  menu.dismiss()
  document.body.classList.toggle('playing',!!game)
  for(const id of ['#pause','#scoreboard','#tips']) $(id).hidden=!game
  for(const id of ['#home','#back']) $(id).hidden=!!game
  $('#round').hidden=true
  $('#pause').ariaLabel=remote?'Leave game':'Pause'
  names()
  resize(!!game)
  tips()
  if(game) comment(previous)
}
function home(){
  remote?.close()
  remote=game=mode=null
  seat=round=0
  demo=match(1)
  reset()
}
function tips() {
  if (!game) return
  const side=layout.wide?'left':'bottom'
  $('#tips').textContent=touch?
    'Drag to move · Hold to charge · Blue on the '+side:
    mode==='local'?'Blue · Mouse or arrows + Space     /     Pink · WASD + Shift':
    'Move mouse or use arrows   ·   Hold click or Space to charge'
}
function start(which) {
  mode=which
  game=match(which==='cpu'?settings.level:null)
  reset()
}
function pause() {
  if(!playing())return
  input.release()
  paused=!remote
  const resume=()=>{
    menu.dismiss()
    previous=performance.now()
    paused=false
  }
  menu.pauseMenu(!!remote,resume,home)
}
function finish(){
  if(finished)return
  finished=true
  settings.games++
  if(game.score[0]>=WIN)settings.wins++
  settings.best=Math.max(settings.best,game.best)
  menu.save()
  menu.dismiss()
  pending=setTimeout(()=>{
    menu.result(game,mode,()=>{
      if(!remote) return start(mode)
      remote.send('rematch',{round})
      $('#again').disabled=true
      $('#vote').textContent='Waiting for your friend…'
    },home)
    $('#vote').textContent=vote
  },1100)
}
function view(data) {
  if(!seat)return data
  const turn=o=>({...o,...target(1,o.x,o.y),vx:-o.vx,vy:-o.vy})
  const {event}=data
  return {...data,score:data.score.toReversed(),players:data.players.toReversed().map(turn),puck:turn(data.puck),
    event:event?{...event,...target(1,event.x,event.y),side:event.side<0?-1:1-event.side}:null}
}
function network(data) {
  switch(data.type){
    case 'created':menu.invite(data.code,home);break
    case 'seat':seat=data.side;break
    case 'state':
      received=performance.now()
      game=view(data)
      if(round!==data.round) {
        round=data.round;mode='online';reset()
      }
      if(game.phase==='over'&&!finished)finish()
      break
    case 'vote':
      vote=data.side===seat?'Waiting for your friend…':'Your friend wants a rematch!'
      if($('#vote'))$('#vote').textContent=vote
      break
    case 'unavailable':home();menu.multi('That room is full or has closed.');break
    case 'left':case 'disconnected':home();menu.lost(data.type);break
  }
}
function join(code) {
  menu.connectPanel(home)
  remote=connect(code?'join':'create',code,{},network,'/hockey')
}
function onlineFrame(time,dt) {
  const cmd=input.read(0,dt)
  const wire=JSON.stringify(cmd)
  if (wire!==priorInput && time-lastSent>=16) {
    remote.send('input',{...cmd,round})
    lastSent=time;priorInput=wire
  }
  if(game.phase!=='live'&&game.phase!=='ready')return game
  const lag=clamp((time-received)/1000,0,.045)
  const b=game.puck
  // Predict only the local handle and short free motion. Contacts and scores
  // always come from the server, including after a network stall.
  const dx=cmd.x-game.players[0].x,dy=cmd.y-game.players[0].y
  const alpha=Math.min(1,1.55/(Math.hypot(dx,dy)||1))
  return {...game,players:[{...game.players[0],x:game.players[0].x+dx*alpha,y:game.players[0].y+dy*alpha},game.players[1]],
    puck:{...b,x:clamp(b.x+b.vx*lag,-4.59,4.59),y:clamp(b.y+b.vy*lag,-8,8)}}
}
function comment(time){
  const e=game.event
  if(e && e.id!==lastEvent) {
    lastEvent=e.id
    if(e.kind!=='serve')burst(e,settings.motion)
    const own=e.side===0||mode==='local'
    sound(e.kind==='goal'?(own?(game.phase==='over'?'win':'point'):'lose'):({rail:'bounce',hit:'hit',slam:'super',serve:'click'})[e.kind])
    if(own && e.kind!=='rail' && settings.vibrate && navigator.vibrate && navigator.userActivation?.hasBeenActive)
      navigator.vibrate(({goal:42,slam:25,hit:9})[e.kind]||0)
    if(e.kind==='slam') until=time+640
  }
  const text=(selector,value)=>{
    const el=$(selector)
    if(el.textContent!==String(value))el.textContent=value
  }
  text('.blue b',game.score[0])
  text('.pink b',game.score[1])
  const sudden=game.score.every(n=>n===WIN-1)
  text('#rally',game.phase==='over'?'Final':time<until?'Power slam!':sudden?'Sudden death':game.rally>=2?game.rally+' hit rally':game.score.includes(WIN-1)?'Match point':'First to '+WIN)
  const ready=game.phase==='ready'
  const ended=game.phase==='over'||game.phase==='goal'
  $('#round').hidden=!ready&&!ended
  if(ready || ended){
    const mine=e?.side===0
    const player=mode==='local'?(mine?'Blue':'Pink'):(mine?'You':'Rival')
    text('#round strong',ready?Math.max(1,Math.ceil(game.timer/.75)):e.bank?'Bank shot!':e.own?'Own goal!':'Goal!')
    text('#round span',ready?(sudden?'Next goal wins':game.score[0]+game.score[1]?'Face-off':mode==='local'?'Blue vs Pink':'You’re blue'):
      (mode==='cpu'&&!mine?'CPU':player)+(mine && mode!=='local'?' score':' scores'))
    $('#round strong').style.color=ready?'white':mine?'var(--blue)':'var(--pink)'
  }
}
function attract(dt) {
  if (!settings.motion){
    demo.players[0].x=1.46;demo.players[1].x=-1.67;demo.puck.y=.46
    return
  }
  const b=demo.puck
  move(demo,0,{x:b.x*.88+Math.sin(previous*.002)*.4,y:b.y>2.2?Math.max(b.y-.5,1):5.61})
  acc+=dt
  while(acc>=DT){step(demo);acc-=DT}
  if (demo.phase==='over')demo=match(1)
}
function frame(time) {
  const dt=clamp((time-previous)/1000,0,.092)
  previous=time
  if(!game) {
    attract(dt)
    draw(demo,time,settings.motion)
  } else if(!paused) {
    if (!remote) {
      move(game,0,input.read(0,dt))
      if(mode==='local')move(game,1,input.read(1,dt))
      acc+=dt
      while(acc>=DT) {step(game);acc-=DT}
      if(game.phase==='over'&&!finished) finish()
    }
    comment(time)
    draw(remote?onlineFrame(time,dt):game,time,settings.motion)
  }
  requestAnimationFrame(frame)
}
menu.wire(start,join,pause)
addEventListener('keydown',e=>{
  if(e.key==='Escape' && playing()){
    e.preventDefault();pause()
  }
})
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return
  if(!remote)pause()
  else if(game)remote.send('input',{...input.read(0,0),round,held:false})
  input.release()
})
addEventListener('pagehide',()=>{if(remote)home()})
addEventListener('resize',()=>{resize(!!game);tips();input.release()})
home()
function invitation() {
  const code=location.hash.slice(1).toUpperCase()
  if(game||remote||!/^[A-Z2-9]{6}$/.test(code))return
  history.replaceState(null,'',location.pathname)
  join(code)
}
addEventListener('hashchange',invitation)
invitation()
requestAnimationFrame(frame)
import('./pieces.js').then(({makePieces})=>setSprites(makePieces())).catch(()=>{})

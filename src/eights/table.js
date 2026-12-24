import zeus from './zeus.svg'
import {rank,suit,nameOf,special,RANKS,SUITS,fits} from '../../shared/eights.js'
const $=s=>document.querySelector(s)
const paths=[
 'M50 5C32 24 5 39 5 61C5 86 33 91 45 74C44 82 40 90 33 95H67C60 90 56 82 55 74C67 91 95 86 95 61C95 39 68 24 50 5Z',
 'M50 94C41 85 5 62 5 34C5 6 35-1 50 20C65-1 95 6 95 34C95 62 59 85 50 94Z',
 'M50 4C28 4 20 27 33 43C14 36 0 51 5 69C9 86 32 92 45 72C44 86 38 91 32 96H68C62 91 56 86 55 72C68 92 91 86 95 69C100 51 86 36 67 43C80 27 72 4 50 4Z',
 'M50 2L90 50L50 98L10 50Z'
]
export function pip(s,css=''){
  return '<svg class="'+css+'" viewBox="0 0 100 100" aria-hidden="true" fill="currentColor"><path d="'+paths[s]+'"/></svg>'
}
function card(c,held,active=false){
  const r=rank(c),s=suit(c),label=special(c)
  const tag=held?'button':'div'
  const corner=RANKS[r-1]+pip(s)
  const icon=r===8?'<img class="star-card" src="'+zeus+'" alt="">':pip(s,'pip')
  const text=nameOf(c)+(label?', '+label:'')
  const action=held?'data-card="'+c+'"'+(active?'':' disabled'):'role="img"'
  return '<'+tag+' '+action+' aria-label="'+text+'" class="face ink'+s+(r===8?' wild':'')+'" title="'+text+'">'+
    '<span class="corner '+(r===10?'ten':'')+'">'+corner+'</span>'+icon+
    (label?'<b class="sticker">'+({2:'+2',8:'Wild',11:'Hop'})[r]+'</b>':'')+
    '<span class="corner end '+(r===10?'ten':'')+'">'+corner+'</span></'+tag+'>'
}
export const motion=()=>!matchMedia('(prefers-reduced-motion:reduce)').matches
function notice(view,name) {
  const e=view.event
  if(!e)return 'First to empty your hand wins'
  const who=name(e.side)
  const next=name((e.side+1)%view.counts.length)
  if(e.type==='draw')return who+' drew a card'
  if(e.type==='pass')return who+' passed'
  if(view.winner!==null)return who+' played '+nameOf(e.card)
  const r=rank(e.card)
  if(r===8)return who+' chose <span>'+SUITS[view.active]+'</span>'
  if(r===11)return '<span>Bunny hop!</span> '+(next==='You'?'You skip a turn':next+' skips a turn')
  if(r===2)return next+' drew <span>+'+e.drawn+'</span>'
  return who+' played '+nameOf(e.card)
}
function label(v,mine,canDraw,other){
  const active='<i class="ink'+v.active+'" aria-label="'+SUITS[v.active]+'">'+pip(v.active)+'</i>'
  if(v.winner!==null)return 'Hand complete'
  if(!mine)return other+'’s turn '+active
  if(canDraw)return v.drawCount?'Draw a card '+active:'Pass this turn'
  return 'Your turn <small>· Match</small> '+active+(rank(v.top)===8?'':' or '+RANKS[v.top%13])
}
export function paint(view,mode,previous) {
  const local=mode==='local'
  const group=view.counts.length>2
  const name=i=>{
    if(!local&&i===view.side)return 'You'
    if(view.bots?.[i])return 'Zeus P'+(i+1)
    return local||group?'Player '+(i+1):mode==='cpu'?'Zeus':'Friend'
  }
  const own=view.winner===null&&view.turn===view.side
  const canDraw=own&&!view.hand.some(c=>fits(view,c))
  const fresh=!previous||previous.round!==view.round
  const changed=fresh||view.seq!==previous.seq
  $('#table').classList.remove('covered')
  $('#opponent').classList.toggle('group',group)
  if(group) {
    $('#backs').innerHTML=view.counts.map((count,i)=>{
      const mine=i===view.side&&!local
      const title=mine?'You':view.bots?.[i]?'Bot':'P'+(i+1)
      return '<div class="seat'+(i===view.turn?' active':'')+(mine?' you':'')+
        '" aria-label="'+name(i)+' · '+count+' cards"><span>'+title+'</span><b>'+count+'</b></div>'
    }).join('')
  } else {
    const count=view.counts[1-view.side]
    $('#rival').textContent=name(1-view.side)
    $('#remaining').textContent=count+(count===1?' card!':' cards')
    const n=Math.min(count,8)
    $('#backs').innerHTML=Array.from({length:n},(_,i)=>'<div class="back" style="--angle:'+((i-(n-1)/2)*4)+'"></div>').join('')
  }
  $('#call').innerHTML=notice(view,name)
  $('#discard').innerHTML=card(view.top,false)
  $('#draw').disabled=!canDraw
  $('#draw').setAttribute('aria-label',view.drawCount?'Draw a card':'Pass turn')
  $('#draw-label').textContent=view.drawCount?'Draw':'Pass'
  $('#turn').classList.toggle('mine',own)
  $('#turn').innerHTML=label(view,own,canDraw,name(view.turn))
  const hand=$('#hand')
  hand.style.setProperty('--gaps',Math.max(1,view.hand.length-1))
  hand.innerHTML=view.hand.map(c=>card(c,true,own&&fits(view,c))).join('')
  const scroll=hand.scrollWidth>hand.clientWidth+3
  $('#hand-count').textContent=(local||group?'Player '+(view.side+1)+' · ':'')+view.hand.length+(view.hand.length===1?' card':' cards')+
    (scroll?' · Swipe to see all':own&&!canDraw?' · Play a raised card':'')
  if(fresh||local)hand.scrollLeft=0
  if(scroll&&own&&!canDraw) {
    const first=hand.querySelector(':enabled')
    if(first&&(first.offsetLeft>hand.scrollLeft+hand.clientWidth-first.offsetWidth||first.offsetLeft<hand.scrollLeft))
      hand.scrollLeft=first.offsetLeft-hand.clientWidth/2+first.offsetWidth/2
  }
  if(!changed||!motion())return
  if(fresh) {
    for(const [i,c] of [...hand.children].entries())c.animate([
      {transform:'translateY(32%) rotate(-8deg)',opacity:0},{transform:'none',opacity:1}
    ],{delay:i*40,duration:235,fill:'backwards',easing:'ease-out'})
  } else if(view.event?.type==='play'){
    const from=view.event.side===view.side?1:-1
    $('#discard .face').animate([
      {transform:'translateY('+(from*85)+'%) scale(.8) rotateY(90deg)',opacity:.4},
      {transform:'none',opacity:1}
    ],{duration:245,easing:'ease-out'})
    if(special(view.top))$('#call').animate([{transform:'translate(-50%,-50%) scale(.73)'},{transform:'translate(-50%,-50%) scale(1.08)'},{transform:'translate(-50%,-50%)'}],340)
  }
  if(!fresh&&view.hand.length>previous.hand.length&&!local) {
    for(const c of [...hand.children].slice(previous.hand.length))
      c.animate([{transform:'translateY(-40%) rotate(-11deg)'},{transform:'none'}],240)
  }
}
let petTimer
export function pet(button) {
  const bun=button.querySelector('img')
  if(motion())bun.animate([
    {transform:'none'},{transform:'translateY(-9%) rotate(-6deg)'},{transform:'translateY(0) rotate(4deg)'},{transform:'none'}
  ],{duration:450,easing:'ease-out'})
  const heart=document.querySelector('.love')||document.createElement('span')
  heart.className='love'
  heart.textContent='♥︎'
  const box=bun.getBoundingClientRect()
  Object.assign(heart.style,{position:'fixed',top:box.top+'px',left:box.left+box.width*.73+'px',fontSize:Math.max(24,box.width*.15)+'px',
    lineHeight:'1',color:'#ff6886',textShadow:'0 2px #861b5a',pointerEvents:'none',zIndex:5})
  document.body.append(heart)
  if(motion())heart.animate([{opacity:0},{opacity:1,offset:.35},{transform:'translateY(-110%)',opacity:0}],{duration:820,fill:'forwards'})
  clearTimeout(petTimer)
  petTimer=setTimeout(()=>heart.remove(),820)
}

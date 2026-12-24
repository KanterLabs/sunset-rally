// Card IDs are private to the hand, the discard pile and the dealer.
// Both the CPU and the human UI make choices from a single player's view.
export const SUITS=['Spades','Hearts','Clubs','Diamonds']
export const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K']
export const rank=c=>c%13+1
export const suit=c=>Math.floor(c/13)
export const nameOf=c=>RANKS[c%13]+' of '+SUITS[suit(c)]
export const special=c=>({2:'Draw two',8:'Wild',11:'Bunny hop'})[rank(c)]||''
export const randomIndex=n=>Math.floor(Math.random()*n)
function shuffle(cards,pick) {
  for(let i=cards.length-1;i>0;i--) {
    const j=pick(i+1)
    ;[cards[i],cards[j]]=[cards[j],cards[i]]
  }
  return cards
}
export const MAX_SEATS=8
export function deal(round=1,pick=randomIndex,size=2) {
  if(!Number.isInteger(size)||size<2||size>MAX_SEATS)throw new RangeError('Invalid table size')
  const deck=shuffle(Array.from({length:52},(_,i)=>i),pick)
  // Start with an ordinary card. No one takes a penalty before playing.
  const [top]=deck.splice(deck.findIndex(c=>!special(c)),1)
  const hands=Array.from({length:size},()=>deck.splice(0,size===2?7:5))
  return {round,seq:0,turn:(round-1)%size,hands,deck,discard:[top],active:suit(top),
    event:null,passes:0,winner:null}
}
export function handFor(game,side) {
  const {round,seq,turn,active,event,winner}=game
  return {round,seq,turn,active,event,winner,side,top:game.discard.at(-1),
    counts:game.hands.map(h=>h.length),hand:game.hands[side].slice(),
    drawCount:game.deck.length||game.discard.length-1}
}
export function fits(view,c) {
  return rank(c)===8||suit(c)===view.active||rank(c)===rank(view.top)
}
function take(game,side,pick) {
  if(!game.deck.length) {
    const top=game.discard.pop()
    game.deck=shuffle(game.discard,pick)
    game.discard=[top]
  }
  if(!game.deck.length)return false
  game.hands[side].push(game.deck.pop())
  return true
}
export function play(game,side,move,pick=randomIndex) {
  if(game.winner!==null||game.turn!==side||move?.round!==game.round||move.seq!==game.seq)return false
  const view=handFor(game,side)
  const hand=game.hands[side]
  const size=game.hands.length,next=(side+1)%size,skip=(side+2)%size
  if(move.type==='draw') {
    if(hand.some(c=>fits(view,c)))return false
    const drew=take(game,side,pick)
    game.event={type:drew?'draw':'pass',side}
    if(!drew||!fits(view,hand.at(-1)))game.turn=next
    game.passes=drew?0:game.passes+1
    if(game.passes===size) {
      const low=Math.min(...view.counts)
      game.winner=view.counts.indexOf(low)===view.counts.lastIndexOf(low)?view.counts.indexOf(low):-1
    }
  } else if(move.type==='play') {
    const c=move.card,i=hand.indexOf(c)
    if(i<0||!fits(view,c))return false
    const r=rank(c)
    if(r===8&&hand.length>1&&(!Number.isInteger(move.choice)||move.choice<0||move.choice>3))return false
    hand.splice(i,1)
    game.discard.push(c)
    game.active=r===8&&hand.length?move.choice:suit(c)
    game.passes=0
    game.event={type:'play',side,card:c,drawn:0}
    if(!hand.length)game.winner=side
    else {
      if(r===2)for(let j=0;j<2;j++)if(take(game,next,pick))game.event.drawn++
      game.turn=(r===2||r===11)?skip:next
    }
  } else return false
  game.seq++
  return true
}

// Zeus saves an eight for a tight spot and chains extra turns. The
// number of cards left across the table is the only information he gets.
export function choose(view,pick=randomIndex) {
  const {round,seq,hand,counts,side}=view
  const count=counts[(side+1)%counts.length]
  const valid=hand.filter(c=>fits(view,c))
  if(!valid.length)return {type:'draw',round,seq}
  const strength=SUITS.map((_,s)=>hand.filter(c=>suit(c)===s&&rank(c)!==8).length)
  const choices=strength.flatMap((n,i)=>n===Math.max(...strength)?[i]:[])
  const choice=choices[pick(choices.length)]
  const score=c=>{
    const r=rank(c)
    const pressure=count<=2?10:4
    return (r===8?-6:strength[suit(c)])+(r===2?pressure+1:r===11?pressure:0)
  }
  const best=Math.max(...valid.map(score))
  const candidates=valid.filter(c=>score(c)===best)
  return {type:'play',card:candidates[pick(candidates.length)],choice,round,seq}
}

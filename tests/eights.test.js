import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,handFor,fits,special,play,choose,rank,suit} from '../shared/eights.js'
const ordered=n=>n-1
const move=(m,card,choice)=>play(m,m.turn,{round:m.round,seq:m.seq,type:'play',card,choice},ordered)
const draw=m=>play(m,m.turn,{round:m.round,seq:m.seq,type:'draw'},ordered)
function table(a,b,deck=[4,5],top=0) {
  return {...deal(),hands:[a,b],deck,discard:[top],active:suit(top)}
}

test('Cranford deals two private hands and a neutral starter, alternating first turn',()=>{
  for(let round=1;round<=20;round++) {
    const m=deal(round)
    assert.equal(m.turn,(round-1)%2)
    assert(!special(m.discard[0]))
    assert.equal(m.deck.length,37)
    assert.equal(m.hands[0].length,7)
    assert.equal(m.hands[1].length,7)
    assert.equal(new Set([...m.hands.flat(),...m.deck,...m.discard]).size,52)
    const view=handFor(m,1)
    assert.deepEqual(view.hand,m.hands[1])
    assert(!('hands' in view||'deck' in view||'discard' in view))
    view.hand.pop()
    assert.equal(m.hands[1].length,7)
  }
})

test('match by suit, rank or Zeus, rejecting illegal, stale and out-of-turn actions without mutation',()=>{
  const m=table([2,13,7,18],[4,8])
  const v=handFor(m,0)
  assert.deepEqual(v.hand.map(c=>fits(v,c)),[true,true,true,false])
  const before=structuredClone(m)
  const a={round:1,seq:0,type:'play',card:2}
  assert(!play(m,1,a))
  assert(!play(m,0,{...a,round:2}))
  assert(!play(m,0,{...a,seq:-1}))
  assert(!move(m,4))
  assert(!move(m,18))
  assert(!draw(m))
  for(const bad of [undefined,-1,4,'2',1.1,null])assert(!move(m,7,bad))
  assert.deepEqual(before,m)
  assert(move(m,7,3))
  assert.equal(m.active,3)
  assert(!fits(handFor(m,1),4))
  assert(fits(handFor(m,1),39))
  assert(!play(m,0,a))
})

test('draw one then play it if possible, otherwise pass without revealing the draw',()=>{
  const m=table([18],[27],[2,47])
  assert(draw(m))
  assert.equal(m.turn,1)
  assert.deepEqual(handFor(m,1).event,{type:'draw',side:0})
  assert(draw(m))
  assert.equal(m.turn,1)
  assert(!draw(m))
  assert(move(m,2))
  assert.equal(m.turn,0)
})
test('twos draw exactly two and jacks hop, the final card ends play immediately',()=>{
  const m=table([1,10,7],[29],[3,4,5])
  assert(move(m,1))
  assert.equal(m.event.drawn,2)
  assert.deepEqual(m.hands[1],[29,5,4])
  assert.equal(m.turn,0)
  assert(move(m,10))
  assert.equal(m.turn,0)
  assert(move(m,7))
  assert.equal(m.winner,0)
  assert(!draw(m))
  const last=table([1],[4])
  assert(move(last,1))
  assert.equal(last.winner,0)
  assert.equal(last.hands[1].length,1)
})
test('recycle preserves the top, and blocked hands terminate instead of looping',()=>{
  const m=table([15],[27],[])
  m.discard.unshift(16,17)
  assert(draw(m))
  assert.deepEqual(m.discard,[0])
  assert.deepEqual(m.deck,[16])
  assert.equal(m.hands[0].at(-1),17)
  for(const [a,winner] of [[[15,28],1],[[15],-1]]) {
    const stuck=table(a,[27],[])
    assert(draw(stuck)&&draw(stuck))
    assert.equal(stuck.winner,winner)
  }
})
test('Zeus finishes seeded matches using only his private view, with every card accounted for',()=>{
  let seed=971
  const next=n=>Math.floor(((seed=seed*16807%2147483647)/2147483647)*n)
  for(let round=1;round<=300;round++) {
    const game=deal(round,next)
    while(game.winner===null) {
      assert(game.seq<500)
      const view=handFor(game,game.turn)
      const action=choose(view,next)
      assert(play(game,view.side,action,next))
      if(action.type==='play'&&rank(action.card)!==8)assert.equal(game.active,suit(action.card))
      assert.equal(new Set([...game.hands.flat(),...game.deck,...game.discard]).size,52)
    }
  }
})

test('larger tables reserve a starter, deal five, and skip precisely the next seat on twos and jacks',()=>{
  for(const n of [1,9,2.5])assert.throws(()=>deal(1,ordered,n),RangeError)
  for(let n=3;n<=8;n++){
    const m=deal(n,ordered,n)
    assert.equal(m.turn,n-1)
    assert.equal(m.deck.length,51-n*5)
    assert(m.hands.every(h=>h.length===5))
    assert.equal(new Set([...m.hands.flat(),...m.deck,...m.discard]).size,52)
    m.hands[n-1]=[1,2]
    m.discard=[0]
    m.active=0
    assert(move(m,1))
    assert.equal(m.hands[0].length,7)
    assert.equal(m.turn,1)
    m.hands[1]=[10,5]
    assert(move(m,10))
    assert.equal(m.turn,3%n)
  }
})
test('seats 2 through 8 complete with legal turns, hidden hands and a conserved deck',()=>{
  let seed=202612
  const next=n=>Math.floor(((seed=seed*48271%2147483647)/2147483647)*n)
  for(let n=2;n<=8;n++)for(let i=1;i<=45;i++) {
    const m=deal(i,next,n)
    while(m.winner===null) {
      const v=handFor(m,m.turn)
      assert.equal(v.counts.length,n)
      assert.equal(v.hand.length,m.hands[m.turn].length)
      assert(play(m,m.turn,choose(v,next),next))
      assert(m.seq<800)
      const cards=[...m.hands.flat(),...m.discard,...m.deck]
      assert.equal(cards.length,52)
      assert.equal(new Set(cards).size,52)
    }
  }
})

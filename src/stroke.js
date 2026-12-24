import { swing,hold } from '../shared/match.js'

// Project only the visual stroke. Stats, scores, sound and unlocks continue
// to use the last server frame, even for a locally predicted perfect hit.
export function previewStroke(game,me,down,at,aim) {
  const copy=structuredClone(game)
  if(copy.press[me]===null)hold(copy,me,Math.min(down,at))
  if(swing(copy,me,at,aim))return copy
}

export function smoothCourt() {
  let last,seq,offset
  return (view,game,dt)=>{
    if(last) {
      const other=view.pose[1],before=last.pose[1]
      const follow=1-Math.exp(-dt*48)
      for(const key of ['x','z','power','swing'])other[key]=before[key]+(other[key]-before[key])*follow
      // Blend small corrections when a confirmed path replaces a prediction.
      // Never interpolate across serves, replays or separate multi-ball shots.
      if(game!==seq) {
        const a=last.ball,b=view.ball
        offset=game.phase==='flight' && last.moving && !game.extra.length &&
          Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.85 ? {x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}:null
      }
      if(offset)for(const axis of ['x','y','z']) {
        offset[axis]*=Math.exp(-dt*42)
        view.ball[axis]+=offset[axis]
      }
    }
    last=view
    seq=game
  }
}

// Scale only the moving surface, keeping aim and HUD in CSS pixels.
// Watch the number of missed 60 Hz frames so a lone stall can't lower
// quality. A sustained recovery is required before raising it again.
export function renderScale() {
  const levels=[1,.76,.54]
  let level=0,frames=0,slow=0,elapsed=0,fast=0
  return function sample(dt) {
    if(dt<=0)return levels[level]
    elapsed+=Math.min(dt,.09)
    if(dt>.020)slow++
    if(++frames===10) {
      if(slow>=5)level=Math.min(levels.length-1,level+(elapsed>.45?2:1))
      fast=elapsed<.183 && level ? fast+elapsed : 0
      if(fast>=1.5) {level--;fast=0}
      frames=elapsed=slow=0
    }
    return levels[level]
  }
}

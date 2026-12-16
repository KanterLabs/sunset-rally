// Gameplay, pointer coordinates and the timing overlay stay at full precision.
// Lower only the WebGL buffer after a run of slow frames. Recover gradually
// so a phone near the threshold doesn't resize its buffer on every rally.
export function renderScale() {
  const levels=[1,.72,.52]
  let level=0,frames=0,elapsed=0,fast=0
  return function sample(dt) {
    if (dt<=0) return levels[level]
    elapsed+=Math.min(dt,.09)
    if (++frames===10) {
      if (elapsed>.45 && level<levels.length-1) level++
      fast=elapsed<.205 && level ? fast+elapsed : 0
      if (fast>=3) { level--;fast=0 }
      frames=elapsed=0
    }
    return levels[level]
  }
}

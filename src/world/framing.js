import { HALF_LENGTH, HALF_WIDTH, HIT_HEIGHT, STEP_BACK, clamp } from '../../shared/court.js'

export const thumbY=(w,h)=>w/h>=1.5?.86:.78
export const PLAY_DISTANCE=8.8

// Frame both ends once. Moving the camera while dragging would also move the
// target. Fit even a return from the back line above the thumb's resting spot.
export function playFrame(w,h,touch,shared) {
  const compact=w/h<.965
  const wide=touch && w/h>=1.5
  const tilt=wide?.49:compact?.74:.56
  const focal=Math.min(h*(compact?1.12:1.34),w*(compact?1.52:1.44))
  if (!touch) return {tilt,focal,center:compact?.479:.473}

  const gap=Math.min(.14*h,clamp(.105*h,54,88))
  const bottom=h*thumbY(w,h)-gap
  const top=shared?h-bottom:.20*h
  const sin=Math.sin(tilt),cos=Math.cos(tilt)
  const projected=z=>(z*sin-HIT_HEIGHT*cos)/(PLAY_DISTANCE-z*cos-HIT_HEIGHT*sin)
  const deep=HALF_LENGTH+STEP_BACK
  const near=projected(deep),far=projected(-deep)
  // Leave room for the contact ring outside the most extreme forehand.
  const margin=clamp(w*.055,23,38)
  const widthFit=(w/2-margin)*(PLAY_DISTANCE-deep*cos-HIT_HEIGHT*sin)/HALF_WIDTH
  const fit=Math.min(focal,(bottom-top)/(near-far),Math.max(1,widthFit))
  const center=shared?(bottom+top-(near+far)*fit)/2:Math.min(.435*h,bottom-near*fit)
  return {tilt,focal:fit,center:center/h}
}

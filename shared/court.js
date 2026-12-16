export const HALF_WIDTH = 1.92
export const HALF_LENGTH = 3.3
export const CONTACT = 3.06
export const HIT_HEIGHT = .54
export const STEP_BACK = .68
export const BALL = .09
export const NET_TOP = .406
export const FLOOR = -1.55
// Cursor travel extends beyond the painted lines, even on the server.
export const AIM_WIDTH = HALF_WIDTH + 1.08
export const AIM_DEPTH = HALF_LENGTH + 1.2
export const GOAL = 5
export const clamp = (x,a,b) => Math.max(a, Math.min(x,b))
export const lerp = (a,b,t) => a + (b-a) * t
export const side = player => player === 0 ? 1 : -1

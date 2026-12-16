export const HALF_WIDTH = 1.92
export const HALF_LENGTH = 3.3
export const CONTACT = 3.06
export const BALL = .09
export const FLOOR = -1.55
export const LIMIT = 1.7
export const GOAL = 5
export const clamp = (x,a,b) => Math.max(a, Math.min(x,b))
export const lerp = (a,b,t) => a + (b-a) * t
export const side = player => player === 0 ? 1 : -1

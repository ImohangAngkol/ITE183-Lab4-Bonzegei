/** Wraps an angle into the range -PI..PI. */
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

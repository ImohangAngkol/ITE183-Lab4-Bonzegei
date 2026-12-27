// Asteroid movement. It depends only on the time, so server and browsers agree on where each one is.

/** Moves a rock along its slow loop around its home position. */
export function driftRock(rock, time) {
  if (!rock.drift) return
  const { x, y, z, reach, period, phase, mirror } = rock.drift
  const turn = (time / period) * Math.PI * 2 + phase
  rock.x = x + mirror * reach * Math.sin(turn)
  rock.y = y + reach * Math.cos(turn)
  rock.z = z + reach * 0.6 * Math.sin(turn * 2)
}

// Values that the server and the browser must agree on.

export const WORLD_WIDTH = 7200
export const WORLD_DEPTH = 4050
export const WORLD_CEILING = 1500 // z is altitude

export const BASES = [
  { x: 490, y: WORLD_DEPTH / 2, z: WORLD_CEILING / 2 },
  { x: WORLD_WIDTH - 490, y: WORLD_DEPTH / 2, z: WORLD_CEILING / 2 },
]

export const TEAM_NAMES = ['CYAN', 'ROSE']
export const TEAM_COLORS = ['#53f4e1', '#ff7697']

export const MAX_PLAYERS = 8
export const WINNING_SCORE = 3

export const TICK_MS = 1000 / 30
export const BULLET_LIFE = 30 // ticks

export const WALL_MARGIN = 18 // closest a ship may get to the arena edge
export const ROCK_PADDING = 40 // closest a ship may get to an obstacle surface
export const THRUST_BLEND = 0.12 // per tick, while steering
export const DRAG_BLEND = 0.045 // per tick, while coasting
export const BOOST_THRESHOLD = 1800 // a boost is active while the cooldown exceeds this (ms)

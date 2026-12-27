// Values that the server and the browser must agree on.

// Scales the arena and everything fixed in it. Ships, speeds and weapons are unaffected.
export const MAP_SCALE = 1.5

export const WORLD_WIDTH = 7200 * MAP_SCALE
export const WORLD_DEPTH = 4050 * MAP_SCALE
export const WORLD_CEILING = 1500 * MAP_SCALE // z is altitude

export const BASES = [
  { x: 490 * MAP_SCALE, y: WORLD_DEPTH / 2, z: WORLD_CEILING / 2 },
  { x: WORLD_WIDTH - 490 * MAP_SCALE, y: WORLD_DEPTH / 2, z: WORLD_CEILING / 2 },
]

export const TEAM_NAMES = ['CYAN', 'ROSE']
export const TEAM_COLORS = ['#53f4e1', '#ff7697']

export const MAX_PLAYERS = 8
export const WINNING_SCORE = 3

export const TICK_MS = 1000 / 30
export const BULLET_LIFE = 30 // ticks

export const WALL_MARGIN = 18 // closest a ship may get to the arena edge
export const SHIP_RADIUS = 60 // solid size of a ship, about the width of the drawn hull
export const THRUST_BLEND = 0.12 // per tick, while steering
export const DRAG_BLEND = 0.045 // per tick, while coasting
const BOOST_DURATION_MS = 1200
const BOOST_RECHARGE_MS = 15000 // starts when the boost ends
export const BOOST_COOLDOWN_MS = BOOST_DURATION_MS + BOOST_RECHARGE_MS
export const BOOST_THRESHOLD = BOOST_RECHARGE_MS // a boost is active while the cooldown exceeds this

export const REVERSE_SPEED = 0.6 // share of forward speed while flying backward

// Penalties while carrying the enemy flag.
export const CARRIER_SPEED = 0.8 // share of normal speed, cruising or boosting
export const CARRIER_FOV = 0.85 // share of the normal field of view

/** flags is indexed by team, so a pilot can only be carrying the other team's. */
export const isCarrier = (flags, pilot) => flags[1 - pilot.team]?.carrier === pilot.id

export const BULLET_SPEED = 90 // units per tick
export const BULLET_RANGE = BULLET_SPEED * BULLET_LIFE
// Bolts in flight stay on their shooter's current line of fire, so they never leave the crosshair.
// Set to false for bolts that keep the direction they were fired in.
export const SHOTS_FOLLOW_AIM = true
export const SHIP_HIT_RADIUS = 90
export const ROCK_HIT_PADDING = 4 // bullets stop this far from an obstacle surface

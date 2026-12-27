// State shared between the browser modules.

export const emptySnapshot = () => ({ players: [], bullets: [], flags: [] })

/** The current connection and the latest data from the server. */
export const session = {
  key: null, // set while connected
  id: undefined, // your pilot ID
  snapshot: emptySnapshot(),
}

/** Per-pilot display state (smoothed position, name label), keyed by pilot ID. */
export const sprites = new Map()

/** Your own ship: aim, predicted position and camera effects. */
export const flight = {
  yaw: 0,
  pitch: 0,
  wantYaw: 0, // where the mouse points; the ship turns toward it
  wantPitch: 0,
  aiming: false,
  predicted: null,
  obstacles: [],
  shake: 0,
  warp: 0, // 1 to 0 while your ship drops out of warp
  roll: { start: -1000, dir: 1 },
}

export const self = () => session.snapshot.players.find((p) => p.id === session.id)

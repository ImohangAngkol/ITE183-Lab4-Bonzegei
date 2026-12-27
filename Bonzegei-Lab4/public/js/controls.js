// Keys held down and one-off actions waiting to be sent to the server.

export const keys = new Set()

export const actions = {
  boost: false,
  trigger: false, // fire button held
  tap: false, // fire button clicked since the last send
  roll: 0,
}

export function releaseControls() {
  keys.clear()
  actions.boost = actions.trigger = actions.tap = false
}

const held = (a, b) => Number(keys.has(a) || keys.has(b))

export const forwardAxis = () => held('w', 'arrowup') - held('s', 'arrowdown')
export const strafeAxis = () => held('d', 'arrowright') - held('a', 'arrowleft')

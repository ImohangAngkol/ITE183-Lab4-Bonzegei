// Browser client: Three.js 3D rendering, input and HUD.
const $ = (s) => document.querySelector(s)
const canvas = $('canvas'),
  form = $('form'),
  notice = $('#notice')
function message(s) {
  notice.hidden = !s
  notice.textContent = s
}
let renderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
} catch (error) {
  form.hidden = true
  message('WebGL unavailable. Enable hardware acceleration and reload.')
  throw error
}
renderer.setSize(1728, 972, false)
renderer.shadowMap.enabled = false

const W = 7200,
  H = 4050,
  TOP = 1500 // keep equal to server/match.js
const teams = ['CYAN', 'ROSE'],
  colors = ['#53f4e1', '#ff7697']
const keys = new Set(),
  sprites = new Map(),
  sparks = []
let key,
  id,
  target,
  source,
  lastDraw = 0,
  boostRequest = false,
  trigger = false,
  tap = false
let state = { players: [], bullets: [], flags: [] }

const scene = new THREE.Scene()
scene.background = new THREE.Color('#090e23') // shown until the skybox loads
// Space nebula skybox by Paul, CC BY 4.0 (see README).
new THREE.TextureLoader().load('skybox.jpg', (sky) => {
  sky.mapping = THREE.EquirectangularReflectionMapping
  sky.colorSpace = THREE.SRGBColorSpace
  scene.background = sky
  scene.backgroundIntensity = 0.9 // dimmed slightly so ships and lasers stay readable
})
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 5, 20000)
camera.position.set(-850, 300, 0)
camera.lookAt(0, 100, 0)
let yaw = 0,
  pitch = 0,
  aiming = false
let wantYaw = 0,
  wantPitch = 0,
  bank = 0,
  shake = 0,
  audio
const lead = $('#lead'),
  hurt = $('#hurt')
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const map = $('#map'),
  pen = map.getContext('2d'),
  cross = $('#cross')
const forward = (a, p) =>
  new THREE.Vector3(Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p))
const sun = new THREE.DirectionalLight('#ffffff', 2)
sun.position.set(-300, 800, 300)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -800, right: 800, top: 600, bottom: -600, far: 1600 })
scene.add(sun, new THREE.HemisphereLight('#bcd0ff', '#1a1030', 1.6))

// The server still works on a flat 1440 x 810 map: map x stays x, map y becomes depth (z).
const place = (object, x, y, height = 150) => object.position.set(x - W / 2, height, y - H / 2)
const mesh = (geometry, color, options = {}) => {
  const m = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, flatShading: true, ...options }),
  )
  m.castShadow = true
  return m
}
const glow = (color) => ({ emissive: color, emissiveIntensity: 0.6 })
const ball = new THREE.SphereGeometry(1, 12, 8)

function ring(radius, color, thickness = 3) {
  const m = mesh(new THREE.TorusGeometry(radius, thickness, 8, 64), color, glow(color))
  m.rotation.x = Math.PI / 2
  return m
}
function makeFlag(color) {
  const group = new THREE.Group()
  const pole = mesh(new THREE.CylinderGeometry(2, 2, 70), '#ffffff')
  pole.position.y = 35
  const shape = new THREE.Shape()
  shape.moveTo(0, 0).lineTo(34, -11).lineTo(0, -24)
  const cloth = mesh(new THREE.ShapeGeometry(shape), color, {
    ...glow(color),
    side: THREE.DoubleSide,
  })
  cloth.position.y = 70
  group.add(pole, cloth)
  group.cloth = cloth
  group.scale.setScalar(2)
  scene.add(group)
  return group
}
function makeShip(color) {
  const group = new THREE.Group()
  const body = mesh(new THREE.ConeGeometry(11, 46, 8).rotateZ(-Math.PI / 2), color, glow(color))
  const wings = mesh(new THREE.CylinderGeometry(22, 22, 4, 3).rotateY(-Math.PI / 2), color)
  wings.position.x = -6
  const cockpit = mesh(ball, '#ffffff')
  cockpit.scale.set(9, 6, 6)
  cockpit.position.set(2, 8, 0)
  group.flame = mesh(
    new THREE.ConeGeometry(6, 20, 8).rotateZ(Math.PI / 2),
    '#ffedab',
    glow('#ffb347'),
  )
  group.add(body, wings, cockpit, group.flame)
  group.shield = mesh(ball, color, { transparent: true, opacity: 0.22 })
  group.shield.scale.setScalar(32)
  group.pips = [0, 1, 2].map((i) => {
    const pip = mesh(new THREE.BoxGeometry(9, 4, 4), color, glow(color))
    pip.position.set(-14, 12, (i - 1) * 12)
    return pip
  })
  group.root = new THREE.Group()
  group.add(...group.pips)
  group.rotation.order = 'YZX'
  group.root.add(group, group.shield)
  group.root.scale.setScalar(2.5)
  scene.add(group.root)
  return group
}

const ships = new Map(),
  shots = [],
  flecks = []
const flags = colors.map(makeFlag)
const drops = colors.map(() => ring(34, '#ffd36c'))
scene.add(...drops)
let world
let obstacles = [],
  mineAt = null

function build(bases, rocks) {
  obstacles = rocks
  mineAt = null
  if (world) {
    scene.remove(world)
    world.traverse((o) => o.geometry?.dispose())
  }
  for (const s of ships.values()) scene.remove(s.root)
  ships.clear()
  world = new THREE.Group()
  colors.forEach((c, team) => {
    const half = mesh(new THREE.BoxGeometry(W / 2, 20, H), team ? '#2a1630' : '#0f2a3c', {
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    })
    place(half, W / 4 + (team * W) / 2, H / 2, -20)
    half.receiveShadow = true
    world.add(half)
  })
  const grid = new THREE.GridHelper(W, 60, '#45547e', '#2a355c')
  grid.scale.z = H / W
  grid.position.y = -8
  const bounds = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(W, TOP, H)),
    new THREE.LineBasicMaterial({ color: '#45547e' }),
  )
  bounds.position.y = TOP / 2
  world.add(bounds)
  world.add(grid)
  bases.forEach(({ x, y, z }, team) => {
    for (const r of [150, 185]) {
      const m = ring(r, colors[team])
      place(m, x, y, z - 25)
      world.add(m)
    }
  })
  for (const { x, y, z, r, kind } of rocks) {
    let shape,
      color = '#66719f',
      options = {}
    if (kind === 'crystal') {
      shape = new THREE.OctahedronGeometry(r)
      color = '#b98cff'
      options = { emissive: '#6a2fd0', emissiveIntensity: 0.8 }
    } else if (kind === 'planet') {
      shape = new THREE.IcosahedronGeometry(r, 3)
      color = '#d9825b'
    } else shape = new THREE.IcosahedronGeometry(r, 1)
    const rock = mesh(shape, color, options)
    place(rock, x, y, z)
    rock.rotation.set(x, y, r)
    world.add(rock)
    if (kind === 'planet') {
      const belt = ring(r * 1.5, '#ffd9a0', 8)
      place(belt, x, y, z)
      world.add(belt)
    }
  }
  const points = []
  for (let i = 0; i < 3000; i++)
    points.push(
      (Math.random() - 0.5) * 14000,
      -300 - Math.random() * 2000,
      (Math.random() - 0.5) * 10000,
    )
  const stars = new THREE.BufferGeometry()
  stars.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  world.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: '#cceaff', size: 3 })))
  scene.add(world)
}
build(
  [
    { x: 490, y: H / 2, z: TOP / 2 },
    { x: W - 490, y: H / 2, z: TOP / 2 },
  ],
  [],
)

// Reuses small meshes for shots and sparks instead of creating new ones every frame.
function dot(pool, i, color, x, y, z, size) {
  if (!pool[i]) scene.add((pool[i] = mesh(ball, color, glow(color))))
  const m = pool[i]
  m.material.color.set(color)
  m.material.emissive.set(color)
  m.scale.setScalar(size)
  place(m, x, y, z)
  m.visible = true
}

function drawMap() {
  const me = state.players.find((p) => p.id === id)
  pen.clearRect(0, 0, map.width, map.height)
  const at = (o) => [(o.x / W) * map.width, (o.y / H) * map.height]
  state.flags.forEach((f, team) => {
    const [x, y] = at(f)
    pen.strokeStyle = colors[team]
    pen.strokeRect(x - 6, y - 6, 12, 12)
  })
  for (const p of state.players) {
    if (!p.hp) continue
    const [x, y] = at(p)
    pen.save()
    pen.translate(x, y)
    pen.rotate((p.id === id ? yaw : p.angle) + (Math.cos(p.pitch) < 0 ? Math.PI : 0))
    pen.fillStyle = p.id === id ? '#ffffff' : colors[p.team]
    pen.beginPath()
    pen.moveTo(9, 0)
    pen.lineTo(-6, 6)
    pen.lineTo(-6, -6)
    pen.fill()
    pen.restore()
    // Arrow shows whether a pilot is above or below you.
    if (me && Math.abs(p.z - me.z) > 150) pen.fillText(p.z > me.z ? '▲' : '▼', x + 7, y - 4)
  }
}
function draw(t) {
  const dt = Math.min(100, t - lastDraw)
  lastDraw = t
  flags.forEach((model, team) => {
    const f = state.flags[team]
    model.visible = Boolean(f)
    drops[team].visible = Boolean(f?.drop)
    if (!f) return
    const c = f.carrier && sprites.get(f.carrier)
    place(model, c ? c.x : f.x, c ? c.y : f.y, c ? c.z + 10 : f.z - 25)
    model.cloth.rotation.y = Math.sin(t / 200) * 0.35
    if (f.drop) place(drops[team], f.x, f.y, f.z - 18)
  })
  for (const m of [...shots, ...flecks]) m.visible = false
  state.bullets.forEach(bolt)
  let used = 0
  for (let i = sparks.length - 1; i >= 0; i--) {
    const { x, y, z, start, c } = sparks[i],
      age = (t - start) / 430
    if (age >= 1) {
      sparks.splice(i, 1)
      continue
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6,
        r = 15 + 55 * age
      dot(
        flecks,
        used++,
        j % 2 ? '#ffedab' : c,
        x + r * Math.cos(a),
        y + r * Math.sin(a),
        z + ((j % 3) - 1) * r * 0.6,
        6 * (1 - age),
      )
    }
  }
  for (const [pid, ship] of ships)
    if (!state.players.some((p) => p.id === pid)) {
      scene.remove(ship.root)
      ships.delete(pid)
    }
  if (state.countdown) {
    aiming = false
    mineAt = null
  }
  for (const p of state.players) {
    const s = sprites.get(p.id)
    if (!s) continue
    if (!ships.has(p.id)) ships.set(p.id, makeShip(colors[p.team]))
    const ship = ships.get(p.id),
      mine = p.id === id
    ship.root.visible = Boolean(p.hp)
    if (!p.hp) {
      if (mine) {
        aiming = false
        mineAt = null
      }
      continue
    }
    // Take the server's heading after joining or respawning, then the mouse leads.
    if (mine && aiming) {
      // The ship chases the mouse aim with some weight, and banks into turns.
      const ease = 1 - Math.exp(-dt / 80),
        limit = dt * 0.006
      const step = Math.max(-limit, Math.min(limit, turn(wantYaw - yaw) * ease))
      yaw = turn(yaw + step)
      pitch = turn(pitch + turn(wantPitch - pitch) * ease)
      const strafe = down('d', 'arrowright') - down('a', 'arrowleft')
      bank += (Math.max(-1, Math.min(1, (step / dt) * 450 + strafe * 0.45)) - bank) * ease
    }
    if (mine && !aiming) {
      yaw = p.angle
      pitch = p.pitch
      wantYaw = yaw
      wantPitch = pitch
      aiming = true
    }
    const follow = 1 - Math.exp(-dt / 32)
    if (mine) Object.assign(s, predict(p, dt))
    else for (const axis of ['x', 'y', 'z']) s[axis] += (p[axis] - s[axis]) * follow
    const delta = p.angle - s.angle
    s.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * follow
    place(ship.root, s.x, s.y, s.z)
    ship.rotation.set(
      (mine ? bank : 0) + rollAngle(ship, p, mine),
      -(mine ? yaw : s.angle),
      mine ? pitch : p.pitch,
    )
    if (!ship.glow) {
      ship.add((ship.glow = glowSprite(colors[p.team], 40)))
      ship.glow.position.x = -30
    }
    ship.glow.scale.setScalar((p.cooldown > 1800 ? 85 : 40) + Math.random() * 8)
    const fast = p.cooldown > 1800
    ship.flame.scale.x = fast ? 2.5 : 1
    ship.flame.position.x = fast ? -48 : -32
    ship.shield.visible = p.shield
    ship.pips.forEach((pip, j) => (pip.visible = j < p.hp))
    if (mine) {
      const look = forward(wantYaw, wantPitch)
      const back = forward(wantYaw, wantPitch).multiplyScalar(-260 - (mineAt?.speed || 0))
      const above = forward(wantYaw, wantPitch + Math.PI / 2).multiplyScalar(105)
      camera.position.copy(ship.root.position).add(back).add(above)
      camera.up.copy(forward(wantYaw, wantPitch + Math.PI / 2))
      camera.lookAt(look.multiplyScalar(500).add(ship.root.position))
      camera.position.x += (Math.random() - 0.5) * shake
      camera.position.y += (Math.random() - 0.5) * shake
      const fovTarget = p.cooldown > 1800 ? 102 : 60 + (mineAt?.speed || 0) * 0.55
      camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-dt / 140))
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const nose = forward(yaw, pitch).multiplyScalar(500).add(ship.root.position).project(camera)
      lead.style.left = (nose.x + 1) * 50 + '%'
      lead.style.top = (1 - nose.y) * 50 + '%'
    }
  }
  camera.updateMatrixWorld()
  for (const p of state.players) {
    const s = sprites.get(p.id)
    if (!s) continue
    const at = new THREE.Vector3(s.x - W / 2, s.z + 70, s.y - H / 2).project(camera)
    s.label.style.visibility = at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1 ? '' : 'hidden'
    s.label.style.left = (at.x + 1) * 50 + '%'
    s.label.style.top = (1 - at.y) * 50 + '%'
  }
  shake *= Math.exp(-dt / 100)
  lead.hidden = !aiming
  speedFx(dt)
  map.hidden = cross.hidden = !key
  drawMap()
  renderer.render(scene, camera)
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
let board = ''
function update() {
  const me = state.players.find((p) => p.id === id)
  if (!me) return
  const health = $('#health')
  health.hidden = false
  health.dataset.hp = me.hp + ' / 3'
  health.style.setProperty('--team', colors[me.team])
  health.setAttribute('aria-label', teams[me.team] + ' team, ' + me.hp + ' of 3 health')
  ;[...health.children].forEach((part, i) => part.classList.toggle('lost', i >= me.hp))
  $('caption').textContent = 'Players ' + state.players.length + '/8'
  if ($('#event').textContent !== state.event) {
    $('#event').textContent = state.event
    $('#event').animate(
      [
        { opacity: 0, translate: '-50% -14px' },
        { opacity: 1, translate: '-50% 0' },
      ],
      350,
    )
  }
  message(
    state.countdown
      ? teams[state.scores.indexOf(3)] + ' wins! New round in ' + state.countdown + 's'
      : me.respawn
        ? 'Respawning in ' + me.respawn + 's'
        : '',
  )
  state.flags.forEach((f, i) => {
    const score = $('#s' + i),
      flag = $('#f' + i)
    if (score.textContent !== String(state.scores[i])) {
      score.textContent = state.scores[i]
      score.animate([{ scale: 2.2, color: '#fff' }, { scale: 1 }], 600)
    }
    flag.textContent = f.carrier ? 'Flag stolen' : f.drop ? 'Flag dropped' : 'Flag home'
    flag.classList.toggle('alert', Boolean(f.carrier || f.drop))
  })
  for (const [pid, s] of sprites)
    if (!state.players.some((p) => p.id === pid)) {
      s.label.remove()
      sprites.delete(pid)
    }
  for (const p of state.players) {
    if (!sprites.has(p.id)) {
      const label = document.createElement('span')
      label.textContent = p.name + (p.id === id ? ' (you)' : '')
      label.style.color = colors[p.team]
      $('#labels').append(label)
      sprites.set(p.id, { ...p, label, trail: [] })
    }
    const s = sprites.get(p.id)
    if (p.id === id) {
      if (p.hp < s.hp) {
        shake = 14
        sound(160, 40, 0.3, 'sawtooth')
        $('#health').animate(
          [
            { translate: '-52% 0' },
            { translate: '-48% 0' },
            { translate: '-51% 0' },
            { translate: '-50% 0' },
          ],
          320,
        )
        hurt.animate([{ opacity: 1 }, { opacity: 0 }], 450)
      }
      if (p.hits > s.hits) {
        sound(1400, 900, 0.08, 'square')
        cross.animate([{ scale: 1.8, borderColor: '#ff5c5c' }, { scale: 1 }], 220)
      }
      if (p.cooldown > s.cooldown + 1000) sound(90, 500, 0.45, 'sawtooth')
    }
    s.hits = p.hits
    s.cooldown = p.cooldown
    if (!p.hp && s.hp)
      for (const c of ['#ffffff', '#ffb347', colors[p.team]])
        sparks.push({ x: p.x, y: p.y, z: p.z, c, start: performance.now() + Math.random() * 180 })
    if (p.hp < s.hp || p.points > s.points)
      sparks.push({ x: p.x, y: p.y, z: p.z, c: colors[p.team], start: performance.now() })
    if (!s.hp && p.hp) Object.assign(s, { x: p.x, y: p.y, angle: p.angle, trail: [] })
    s.hp = p.hp
    s.points = p.points
    s.label.hidden = !p.hp
  }
  const rows = [...state.players]
    .sort((a, b) => b.points - a.points)
    .map((p) => [
      p.team,
      p.name + (p.id === id ? ' (you)' : ''),
      p.captures,
      p.returns,
      p.kills,
      p.points,
    ])
  const stamp = JSON.stringify(rows)
  if (stamp === board) return
  board = stamp
  const body = $('tbody')
  body.replaceChildren()
  for (const [team, ...fields] of rows) {
    const row = body.insertRow()
    row.style.color = colors[team]
    if (fields[0].endsWith(' (you)')) row.className = 'you'
    for (const value of fields) row.insertCell().textContent = value
  }
}
form.onsubmit = (e) => {
  e.preventDefault()
  form.hidden = true
  source =
    voiceChat.openMatch?.($('input').value) ??
    new EventSource('/join?name=' + encodeURIComponent($('input').value))
  voiceChat.attach(source)
  source.addEventListener('ready', (e) => {
    const data = JSON.parse(e.data)
    key = data.key
    id = data.id
    voiceChat.connect(key, id, sprites)
    build(data.bases, data.rocks)
    for (const s of sprites.values()) s.label.remove()
    sprites.clear()
    state = { players: [], bullets: [], flags: [] }
    previous = ''
  })
  source.addEventListener('full', () => {
    source.close()
    message('Arena full. Reload when a spot opens.')
  })
  source.onerror = () => {
    voiceChat.disconnect()
    key = null
    message('Reconnecting...')
  }
  source.onmessage = (e) => {
    state = JSON.parse(e.data)
    update()
  }
}
function look(e) {
  // Upside down, yaw must run the other way so the mouse still steers the way it looks.
  wantYaw += e.movementX * 0.0022 * (Math.cos(wantPitch) < 0 ? -1 : 1)
  wantYaw = turn(wantYaw)
  wantPitch = turn(wantPitch - e.movementY * 0.0032)
}
const locked = () => document.pointerLockElement === canvas
canvas.onpointerdown = (e) => {
  if (!key) return
  audio ??= new AudioContext()
  if (e.pointerType !== 'mouse') return canvas.setPointerCapture(e.pointerId)
  // The first click captures the mouse; later clicks shoot.
  if (!locked()) canvas.requestPointerLock()
  else if (e.button === 0) trigger = tap = true
}
canvas.onpointermove = (e) => {
  if (locked() || e.buttons) look(e)
}
window.onpointerup = () => (trigger = false)
window.onblur = () => {
  keys.clear()
  boostRequest = trigger = tap = false
}
window.onkeydown = (e) => {
  if (!key || !menu.hidden) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) boostRequest = true
    return
  }
  if (e.key.startsWith('Arrow')) e.preventDefault()
  keys.add(e.key.toLowerCase())
  const dir = { q: -1, e: 1 }[e.key.toLowerCase()]
  if (dir && !e.repeat && aiming && performance.now() - ownRoll.start > 1200) {
    ownRoll = { start: performance.now(), dir }
    rollRequest = dir
    if (mineAt) {
      mineAt.vx -= Math.sin(yaw) * dir * 60
      mineAt.vy += Math.cos(yaw) * dir * 60
    }
    sound(300, 900, 0.35, 'triangle')
  }
}
window.onkeyup = (e) => keys.delete(e.key.toLowerCase())
const down = (a, b) => Number(keys.has(a) || keys.has(b))
let rollRequest = 0
let previous = '',
  sent = 0,
  busy = false
setInterval(async () => {
  if (!key || busy || !aiming) return
  const path =
    (mineAt
      ? '/move?x=' +
        mineAt.x.toFixed(0) +
        '&y=' +
        mineAt.y.toFixed(0) +
        '&z=' +
        mineAt.z.toFixed(0) +
        '&'
      : '/move?') +
    'forward=' +
    (down('w', 'arrowup') - down('s', 'arrowdown')) +
    '&strafe=' +
    (down('d', 'arrowright') - down('a', 'arrowleft')) +
    '&yaw=' +
    yaw.toFixed(3) +
    '&pitch=' +
    pitch.toFixed(3) +
    (rollRequest ? '&roll=' + rollRequest : '') +
    (boostRequest ? '&boost=1' : '') +
    (tap || trigger ? '&fire=1' : '')
  boostRequest = tap = false
  rollRequest = 0
  if (path === previous && Date.now() - sent < 150) return
  busy = true
  try {
    if (source.move) source.move(path)
    else await fetch(path, { method: 'POST', headers: { 'x-player': key } })
    previous = path
    sent = Date.now()
  } catch {
    previous = ''
  } finally {
    busy = false
  }
}, 30)

// Effects: additive glows, laser bolts, space dust and synthesised sounds.
function glowSprite(color, size) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d'),
    fill = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  fill.addColorStop(0, '#ffffff')
  fill.addColorStop(0.3, color)
  fill.addColorStop(1, 'transparent')
  g.fillStyle = fill
  g.fillRect(0, 0, 64, 64)
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  sprite.scale.setScalar(size)
  return sprite
}
const offsets = new Map()
function bolt(b, i) {
  if (!shots[i]) {
    const group = new THREE.Group()
    const beam = new THREE.CylinderGeometry(1.6, 1.6, 34).rotateZ(-Math.PI / 2)
    group.tips = []
    for (const side of [-11, 11]) {
      const core = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: '#ffffff' }))
      core.position.z = side
      group.add(core)
    }
    group.halo = colors.map((c) => glowSprite(c, 42))
    group.add(...group.halo)
    group.rotation.order = 'YZX'
    scene.add((shots[i] = group))
  }
  const m = shots[i]
  // Start each bolt at the ship as drawn, then blend into the server's real path.
  if (!offsets.has(b.n)) {
    const s = sprites.get(b.owner),
      ticks = 30 - b.life
    offsets.set(
      b.n,
      s
        ? {
            x: s.x - (b.x - b.vx * ticks),
            y: s.y - (b.y - b.vy * ticks),
            z: s.z - (b.z - b.vz * ticks),
          }
        : { x: 0, y: 0, z: 0 },
    )
    if (offsets.size > 400) offsets.delete(offsets.keys().next().value)
  }
  const o = offsets.get(b.n),
    k = b.life / 30
  place(m, b.x + o.x * k, b.y + o.y * k, b.z + o.z * k)
  m.rotation.set(0, -Math.atan2(b.vy, b.vx), Math.atan2(b.vz, Math.hypot(b.vx, b.vy)))
  m.halo.forEach((h, team) => (h.visible = team === b.team))
  m.visible = true
  if (b.owner === id && b.life >= 26 && performance.now() - (m.heard || 0) > 150) {
    m.heard = performance.now()
    sound(880, 180, 0.12, 'sawtooth')
  }
}
function sound(from, to, seconds, type) {
  if (!audio) return
  const now = audio.currentTime,
    tone = audio.createOscillator(),
    gain = audio.createGain()
  tone.type = type
  tone.frequency.setValueAtTime(from, now)
  tone.frequency.exponentialRampToValueAtTime(to, now + seconds)
  gain.gain.setValueAtTime(0.06, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds)
  tone.connect(gain).connect(audio.destination)
  tone.start(now)
  tone.stop(now + seconds)
}
// World-space dust that stretches into streaks the faster you fly.
const specks = Array.from({ length: 1400 }, () =>
  new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(
    1400,
  ),
)
const dust = new THREE.LineSegments(
  new THREE.BufferGeometry().setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(8400), 3),
  ),
  new THREE.LineBasicMaterial({ color: '#bfe0ff', transparent: true, opacity: 0.7 }),
)
dust.frustumCulled = false
scene.add(dust)
const warp = $('#warp'),
  ink = warp.getContext('2d')
const rays = Array.from({ length: 220 }, () => ({
  a: Math.random() * Math.PI * 2,
  d: Math.random(),
}))
let power = 0,
  ownRoll = { start: -1000, dir: 1 }
function rollAngle(ship, p, mine) {
  const now = performance.now()
  if (!mine && ship.rolls !== undefined && p.rolls > ship.rolls)
    ship.roll = { start: now, dir: p.rollDir }
  ship.rolls = p.rolls
  const roll = mine ? ownRoll : ship.roll
  const t = roll ? (now - roll.start) / 600 : 1
  return t < 1 ? roll.dir * Math.PI * 2 * t * t * (3 - 2 * t) : 0
}
function speedFx(dt) {
  const me = state.players.find((p) => p.id === id)
  const m = me?.hp ? mineAt : null
  const boosting = Boolean(m) && me.cooldown > 1800
  const points = dust.geometry.attributes.position
  const stretch = boosting ? 12 : 4
  specks.forEach((s, i) => {
    // Wrap each speck into a box around the camera.
    for (const a of ['x', 'y', 'z'])
      s[a] = camera.position[a] + ((((s[a] - camera.position[a] + 700) % 1400) + 1400) % 1400) - 700
    points.setXYZ(i * 2, s.x, s.y, s.z)
    points.setXYZ(
      i * 2 + 1,
      s.x - (m?.vx || 0) * stretch - 1,
      s.y - (m?.vz || 0) * stretch,
      s.z - (m?.vy || 0) * stretch,
    )
  })
  points.needsUpdate = true
  const target = boosting ? 1 : Math.min(0.45, (m?.speed || 0) / 100)
  power += (target - power) * (1 - Math.exp(-dt / (boosting ? 90 : 260)))
  ink.clearRect(0, 0, 576, 324)
  if (power < 0.03) return
  ink.globalCompositeOperation = 'lighter'
  const tint = ink.createRadialGradient(288, 162, 60, 288, 162, 340)
  tint.addColorStop(0, 'transparent')
  tint.addColorStop(1, `rgba(70, 130, 255, ${power * 0.55})`)
  ink.fillStyle = tint
  ink.fillRect(0, 0, 576, 324)
  for (const r of rays) {
    r.d = (r.d + (dt / 1000) * (0.5 + power * 2.5) * (0.3 + r.d)) % 1
    const near = 50 + r.d * 320,
      far = near + 8 + power * power * 150 * r.d
    ink.strokeStyle = `rgba(190, 225, 255, ${Math.min(1, power * 1.3) * r.d})`
    ink.lineWidth = 0.5 + power * 1.8 * r.d
    ink.beginPath()
    ink.moveTo(288 + Math.cos(r.a) * near, 162 + Math.sin(r.a) * near)
    ink.lineTo(288 + Math.cos(r.a) * far, 162 + Math.sin(r.a) * far)
    ink.stroke()
  }
}

// Moves your own ship straight away, then gently corrects it toward the server.
function predict(server, dt) {
  const far =
    mineAt && Math.hypot(server.x - mineAt.x, server.y - mineAt.y, server.z - mineAt.z) > 2500
  if (!mineAt || far)
    mineAt = { x: server.x, y: server.y, z: server.z, vx: 0, vy: 0, vz: 0, past: [] }
  const m = mineAt,
    now = performance.now(),
    step = Math.min(dt, 50) / (1000 / 30)
  const f = down('w', 'arrowup') - down('s', 'arrowdown')
  const side = down('d', 'arrowright') - down('a', 'arrowleft')
  const flat = Math.cos(pitch),
    cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  const want = {
    x: f * cos * flat - side * sin,
    y: f * sin * flat + side * cos,
    z: f * Math.sin(pitch),
  }
  const length = Math.hypot(want.x, want.y, want.z)
  const scale = length > 0.01 ? (server.cooldown > 1800 ? 64 : 45) / length : 0
  const blend = 1 - Math.pow(1 - (scale ? 0.12 : 0.045), step)
  const limits = { x: W, y: H, z: TOP }
  for (const a of ['x', 'y', 'z']) {
    m['v' + a] += (want[a] * scale - m['v' + a]) * blend
    m[a] = Math.max(18, Math.min(limits[a] - 18, m[a] + m['v' + a] * step))
  }
  for (const r of obstacles) {
    const len = Math.hypot(m.x - r.x, m.y - r.y, m.z - r.z)
    if (len && len < r.r + 40)
      for (const a of ['x', 'y', 'z']) m[a] = r[a] + ((m[a] - r[a]) / len) * (r.r + 40)
  }
  m.speed = Math.hypot(m.vx, m.vy, m.vz)
  return { x: m.x, y: m.y, z: m.z }
}

// Fill the window, and toggle the leaderboard with Tab.
function fit() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', fit)
fit()
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || !key) return
  e.preventDefault()
  if (!e.repeat) $('table').hidden = !$('table').hidden
})

// Settings menu. Esc frees a captured mouse, which opens the menu.
const menu = $('#menu')
let unlockedAt = 0
function showMenu(open) {
  menu.hidden = !open
  if (!open) return
  keys.clear()
  trigger = tap = boostRequest = false
  for (const radio of menu.querySelectorAll('[name=talk]'))
    radio.checked = radio.value === voiceChat.mode
}
document.addEventListener('pointerlockchange', () => {
  if (!locked()) unlockedAt = performance.now()
  showMenu(!locked() && Boolean(key))
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && key && performance.now() - unlockedAt > 300) showMenu(menu.hidden)
})
menu.onchange = (e) => voiceChat.setMode(e.target.value)
// Clicking the dimmed area closes the menu and captures the mouse again.
menu.onclick = (e) => {
  if (e.target !== menu) return
  showMenu(false)
  canvas.requestPointerLock()?.catch?.(() => {})
}

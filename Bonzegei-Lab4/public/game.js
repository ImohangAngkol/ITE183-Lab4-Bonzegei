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
renderer.shadowMap.enabled = true

const teams = ['CYAN', 'ROSE'],
  colors = ['#53f4e1', '#ff7697']
const boost = $('#boost'),
  fire = $('#fire'),
  keys = new Set(),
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
scene.background = new THREE.Color('#090e23')
const camera = new THREE.PerspectiveCamera(45, 16 / 9, 10, 5000)
camera.position.set(0, 990, 730)
camera.lookAt(0, 0, 40)
const sun = new THREE.DirectionalLight('#ffffff', 2)
sun.position.set(-300, 800, 300)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -800, right: 800, top: 600, bottom: -600, far: 1600 })
scene.add(sun, new THREE.HemisphereLight('#bcd0ff', '#1a1030', 1.6))

// The server still works on a flat 1440 x 810 map: map x stays x, map y becomes depth (z).
const place = (object, x, y, height = 0) => object.position.set(x - 720, height, y - 405)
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
    pip.position.set((i - 1) * 12, -16, 26)
    return pip
  })
  group.root = new THREE.Group()
  group.root.add(group, group.shield, ...group.pips)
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

function build(bases, rocks) {
  if (world) {
    scene.remove(world)
    world.traverse((o) => o.geometry?.dispose())
  }
  for (const s of ships.values()) scene.remove(s.root)
  ships.clear()
  world = new THREE.Group()
  colors.forEach((c, team) => {
    const half = mesh(new THREE.BoxGeometry(720, 20, 810), team ? '#2a1630' : '#0f2a3c')
    place(half, 360 + team * 720, 405, -35)
    half.receiveShadow = true
    world.add(half)
  })
  const grid = new THREE.GridHelper(1440, 24, '#45547e', '#2a355c')
  grid.scale.z = 810 / 1440
  grid.position.y = -24
  world.add(grid)
  bases.forEach(({ x, y }, team) => {
    for (const r of [65, 78]) {
      const m = ring(r, colors[team])
      place(m, x, y, -20)
      world.add(m)
    }
  })
  for (const { x, y, r } of rocks) {
    const rock = mesh(new THREE.IcosahedronGeometry(r, 1), '#66719f')
    place(rock, x, y)
    rock.rotation.set(x, y, r)
    world.add(rock)
  }
  const points = []
  for (let i = 0; i < 900; i++)
    points.push(
      (Math.random() - 0.5) * 3200,
      -150 - Math.random() * 500,
      (Math.random() - 0.5) * 2200,
    )
  const stars = new THREE.BufferGeometry()
  stars.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  world.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: '#cceaff', size: 3 })))
  scene.add(world)
}
build(
  [
    { x: 98, y: 405 },
    { x: 1342, y: 405 },
  ],
  [],
)

// Reuses small meshes for shots and sparks instead of creating new ones every frame.
function dot(pool, i, color, x, y, size) {
  if (!pool[i]) scene.add((pool[i] = mesh(ball, color, glow(color))))
  const m = pool[i]
  m.material.color.set(color)
  m.material.emissive.set(color)
  m.scale.setScalar(size)
  place(m, x, y)
  m.visible = true
}

function draw(t) {
  const dt = Math.min(100, t - lastDraw)
  lastDraw = t
  flags.forEach((model, team) => {
    const f = state.flags[team]
    model.visible = Boolean(f)
    drops[team].visible = Boolean(f?.drop)
    if (!f) return
    const carrier = f.carrier && sprites.get(f.carrier)
    place(model, carrier ? carrier.x : f.x, carrier ? carrier.y : f.y, carrier ? 10 : -25)
    model.cloth.rotation.y = Math.sin(t / 200) * 0.35
    if (f.drop) place(drops[team], f.x, f.y, -18)
  })

  for (const m of [...shots, ...flecks]) m.visible = false
  state.bullets.forEach((b, i) => dot(shots, i, colors[b.team], b.x, b.y, 7))
  let used = 0
  for (let i = sparks.length - 1; i >= 0; i--) {
    const { x, y, start, c } = sparks[i],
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
        6 * (1 - age),
      )
    }
  }

  for (const [pid, ship] of ships)
    if (!state.players.some((p) => p.id === pid)) {
      scene.remove(ship.root)
      ships.delete(pid)
    }
  for (const p of state.players) {
    const s = sprites.get(p.id)
    if (!s) continue
    if (!ships.has(p.id)) ships.set(p.id, makeShip(colors[p.team]))
    const ship = ships.get(p.id)
    ship.root.visible = Boolean(p.hp)
    if (!p.hp) continue
    const delta = p.angle - s.angle
    s.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt / 45))
    const follow = 1 - Math.exp(-dt / 32)
    s.x += (p.x - s.x) * follow
    s.y += (p.y - s.y) * follow
    place(ship.root, s.x, s.y)
    ship.rotation.y = -s.angle
    const fast = p.cooldown > 2700
    ship.flame.scale.x = fast ? 2.5 : 1
    ship.flame.position.x = fast ? -48 : -32
    ship.shield.visible = p.shield
    ship.pips.forEach((pip, j) => (pip.visible = j < p.hp))
    const at = new THREE.Vector3(s.x - 720, 38, s.y - 405).project(camera)
    s.label.style.left = Math.max(7, Math.min(93, (at.x + 1) * 50)) + '%'
    s.label.style.top = Math.max(4, (1 - at.y) * 50) + '%'
  }
  renderer.render(scene, camera)
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
let board = ''
function update() {
  const me = state.players.find((p) => p.id === id)
  if (!me) return
  const own = state.flags[me.team],
    enemy = state.flags[1 - me.team]
  const carrying = enemy.carrier === id,
    away = own.carrier || own.drop
  $('#hint').textContent = carrying
    ? away
      ? 'You have the flag! Recover yours before scoring.'
      : 'Bring the flag to your ' + teams[me.team] + ' ring!'
    : away
      ? 'Recover your flag!'
      : 'Steal the ' + teams[1 - me.team] + ' flag and return to base.'
  $('#statusText').textContent =
    teams[me.team] + ' · ' + me.hp + '/3 HP · ' + state.players.length + '/8'
  $('#statusText').style.color = colors[me.team]
  $('#event').textContent = state.event
  message(
    state.countdown
      ? teams[state.scores.indexOf(3)] + ' wins! New round in ' + state.countdown + 's'
      : me.respawn
        ? 'Respawning in ' + me.respawn + 's'
        : '',
  )
  boost.style.setProperty('--fill', 100 - me.cooldown / 30 + '%')
  boost.textContent = me.cooldown
    ? 'BOOST ' + (Math.ceil(me.cooldown / 100) / 10).toFixed(1) + 's'
    : 'SPACE · BOOST'
  state.flags.forEach((f, i) => {
    $('#s' + i).textContent = state.scores[i]
    $('#f' + i).textContent = f.carrier ? 'STOLEN' : f.drop ? 'DROPPED' : 'HOME'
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
    if (p.hp < s.hp || p.points > s.points)
      sparks.push({ x: p.x, y: p.y, c: colors[p.team], start: performance.now() })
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
    $('.actions').hidden = $('table').hidden = false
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
const ray = new THREE.Raycaster()
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
function steer(e) {
  const r = canvas.getBoundingClientRect()
  const mouse = new THREE.Vector2(
    ((e.clientX - r.left) / r.width) * 2 - 1,
    1 - ((e.clientY - r.top) / r.height) * 2,
  )
  ray.setFromCamera(mouse, camera)
  const hit = ray.ray.intersectPlane(ground, new THREE.Vector3())
  if (hit) target = [hit.x + 720, hit.z + 405]
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  steer(e)
}
canvas.onpointermove = (e) => {
  if (e.buttons) steer(e)
}
canvas.onlostpointercapture = () => (target = null)
fire.onpointerdown = (e) => {
  fire.setPointerCapture(e.pointerId)
  trigger = tap = true
}
fire.onlostpointercapture = () => (trigger = false)
boost.onclick = () => {
  boostRequest = true
  boost.blur()
}
window.onblur = () => {
  keys.clear()
  target = null
  boostRequest = trigger = tap = false
}
window.onkeydown = (e) => {
  if (!key) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) boostRequest = true
    return
  }
  if (e.code === 'KeyF' && !e.repeat) tap = true
  if (e.key.startsWith('Arrow')) e.preventDefault()
  keys.add(e.key.toLowerCase())
}
window.onkeyup = (e) => keys.delete(e.key.toLowerCase())
const down = (a, b) => Number(keys.has(a) || keys.has(b))
let previous = '',
  sent = 0,
  busy = false
setInterval(async () => {
  if (!key || busy) return
  const x = down('d', 'arrowright') - down('a', 'arrowleft'),
    y = down('s', 'arrowdown') - down('w', 'arrowup')
  const turn = Number(keys.has('e')) - Number(keys.has('q'))
  const shooting = tap || trigger || keys.has('f')
  const input = target
    ? 'aim=1&x=' + Math.round(target[0]) + '&y=' + Math.round(target[1])
    : 'x=' + x + '&y=' + y + '&turn=' + turn
  const path = '/move?' + input + (boostRequest ? '&boost=1' : '') + (shooting ? '&fire=1' : '')
  boostRequest = tap = false
  if (path === previous && (!(target || x || y || turn || shooting) || Date.now() - sent < 150))
    return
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

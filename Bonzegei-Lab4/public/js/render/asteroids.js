// Loads the asteroid shapes. This is a small reader for this one GLB file, not a general loader.
const URL_PATH = 'assets/asteroids.glb'
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3 }
const ARRAYS = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }

function parse(buffer) {
  const header = new DataView(buffer)
  const jsonLength = header.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)))
  const binStart = 28 + jsonLength

  const bytes = (index) => {
    const view = json.bufferViews[index]
    const start = binStart + (view.byteOffset || 0)
    return buffer.slice(start, start + view.byteLength)
  }

  function attribute(index) {
    const accessor = json.accessors[index]
    const view = json.bufferViews[accessor.bufferView]
    const Type = ARRAYS[accessor.componentType]
    const size = COMPONENTS[accessor.type]
    const source = new Type(bytes(accessor.bufferView))
    const first = (accessor.byteOffset || 0) / Type.BYTES_PER_ELEMENT
    const stride = view.byteStride ? view.byteStride / Type.BYTES_PER_ELEMENT : size
    const data = new Type(accessor.count * size)
    for (let i = 0; i < accessor.count; i++) {
      for (let c = 0; c < size; c++) data[i * size + c] = source[first + i * stride + c]
    }
    return new THREE.BufferAttribute(data, size)
  }

  return { json, bytes, attribute }
}

// Centers a shape and sizes it so that a scale of r matches a collision sphere of radius r.
function normalize(geometry) {
  geometry.center()
  const position = geometry.getAttribute('position')
  const vertex = new THREE.Vector3()
  let total = 0
  for (let i = 0; i < position.count; i++) total += vertex.fromBufferAttribute(position, i).length()
  const scale = (0.92 * position.count) / total
  geometry.scale(scale, scale, scale)
  geometry.computeBoundingSphere()
  return geometry
}

async function load() {
  const response = await fetch(URL_PATH)
  if (!response.ok) throw Error('HTTP ' + response.status)
  const { json, bytes, attribute } = parse(await response.arrayBuffer())

  const geometries = json.meshes.map(({ primitives: [primitive] }) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', attribute(primitive.attributes.POSITION))
    geometry.setAttribute('normal', attribute(primitive.attributes.NORMAL))
    geometry.setAttribute('uv', attribute(primitive.attributes.TEXCOORD_0))
    geometry.setIndex(attribute(primitive.indices))
    return normalize(geometry)
  })

  const image = json.images[0]
  const blob = new Blob([bytes(image.bufferView)], { type: image.mimeType })
  const map = new THREE.Texture(await createImageBitmap(blob))
  map.colorSpace = THREE.SRGBColorSpace
  map.flipY = false
  map.needsUpdate = true

  return { geometries, material: new THREE.MeshStandardMaterial({ map, roughness: 0.9 }) }
}

let loading
export const loadAsteroids = () => (loading ??= load())

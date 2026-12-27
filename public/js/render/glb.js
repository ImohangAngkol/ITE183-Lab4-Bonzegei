// A small reader for the game's own GLB models (one texture each). Not a general loader.
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3 }
const ARRAYS = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }

export async function loadGlb(path) {
  const response = await fetch(path)
  if (!response.ok) throw Error('HTTP ' + response.status)
  const buffer = await response.arrayBuffer()
  const jsonLength = new DataView(buffer).getUint32(12, true)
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

  // One geometry per mesh primitive, in the mesh's own coordinates.
  const geometries = json.meshes.flatMap((mesh) =>
    mesh.primitives.map((primitive) => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', attribute(primitive.attributes.POSITION))
      geometry.setAttribute('normal', attribute(primitive.attributes.NORMAL))
      geometry.setAttribute('uv', attribute(primitive.attributes.TEXCOORD_0))
      geometry.setIndex(attribute(primitive.indices))
      return geometry
    }),
  )

  const image = json.images[0]
  const blob = new Blob([bytes(image.bufferView)], { type: image.mimeType })
  const map = new THREE.Texture(await createImageBitmap(blob))
  map.colorSpace = THREE.SRGBColorSpace
  map.flipY = false
  // Keep the hard pixel edges of pixel-art textures.
  if (json.samplers?.[0]?.magFilter === 9728) map.magFilter = THREE.NearestFilter
  map.needsUpdate = true

  return { json, geometries, map }
}

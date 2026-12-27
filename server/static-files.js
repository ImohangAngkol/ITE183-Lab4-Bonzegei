// Serves the files in public/. Only files found at startup can be requested.
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, sep } from 'node:path'

const PUBLIC_DIR = join(import.meta.dirname, '..', 'public')

const CONTENT_TYPES = {
  '.css': 'text/css',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
}

const routes = new Map(
  readdirSync(PUBLIC_DIR, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && Object.hasOwn(CONTENT_TYPES, extname(entry.name)))
    .map((entry) => {
      const file = join(entry.parentPath, entry.name)
      return ['/' + relative(PUBLIC_DIR, file).split(sep).join('/'), file]
    }),
)
routes.set('/', routes.get('/index.html'))

/** Returns { type, body } for a public path, or null if there is no such file. */
export function readPublicFile(path) {
  const file = routes.get(path)
  if (!file) return null
  return { type: CONTENT_TYPES[extname(file)], body: readFileSync(file) }
}

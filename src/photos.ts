import { small } from './lib'
import type { Bindings } from './lib'

// Photos live in a public Supabase Storage bucket, so reading needs no key. The secret key only adds and deletes.
// Browsers always ask our own /img/ address, so the pages never depend on where photos are kept.
const objects = (env: Bindings) => `${env.SUPABASE_URL}/storage/v1/object`
const change = async (env: Bindings, method: string, path: string, type: string, body: BodyInit) => {
  const res = await fetch(`${objects(env)}/${env.SUPABASE_BUCKET}${path}`, {
    method, body, headers: { apikey: env.SUPABASE_KEY ?? '', 'content-type': type, 'cache-control': 'max-age=31536000' },
  })
  if (!res.ok) console.error('Supabase refused a photo change', method, res.status, await res.text())
  return res.ok
}

export const removePhotos = (env: Bindings, names: string[]) => change(env, 'DELETE', '', 'application/json', JSON.stringify({ prefixes: names }))

const TYPES: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' }
export const isPhoto = (large: unknown, little: unknown) => large instanceof File && little instanceof File && large.type in TYPES && large.type === little.type

/** Checks the first bytes, because anyone can send any file and call it a photo. */
export const looksLikePhoto = async (file: File) => {
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  return file.type === 'image/webp' ? /^RIFF[^]{4}WEBP$/.test(start) : file.type === 'image/jpeg' && start.startsWith('\xff\xd8\xff')
}

/** The two stored files behind one picture address. */
export const sizes = (src: string) => [src.slice(5), small(src).slice(5)]

/** Saves both sizes of a photo, or neither. Returns its address, or null. */
export const savePhoto = async (env: Bindings, large: File, little: File) => {
  const src = `/img/${crypto.randomUUID()}.${TYPES[large.type]}`
  const saved = await Promise.all(sizes(src).map((name, i) => change(env, 'POST', `/${name}`, large.type, i ? little : large)))
  if (saved.every(Boolean)) return src
  if (saved.some(Boolean)) await removePhotos(env, sizes(src))
  return null
}

/** Null when the photo does not exist. */
export const readPhoto = async (env: Bindings, name: string, seen = '') => {
  const res = await fetch(`${objects(env)}/public/${env.SUPABASE_BUCKET}/${name}`, { headers: seen ? { 'if-none-match': seen } : {} })
  if (!res.ok && res.status !== 304) {
    // Supabase answers 400 for a missing photo. Anything else means the storage itself has a problem.
    if (res.status !== 400 && res.status !== 404) console.error('Supabase could not give a photo', res.status, await res.text())
    return null
  }
  const headers = new Headers({
    'content-type': name.endsWith('.webp') ? 'image/webp' : 'image/jpeg',
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff',
  })
  const etag = res.headers.get('etag')
  if (etag) headers.set('etag', etag)
  return new Response(res.body, { status: res.status, headers })
}

import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { MiddlewareHandler } from 'hono'
import type { App, Bindings, Ctx } from './lib'

const COOKIE = 'lisha_admin'
const DAYS = 60
const enc = new TextEncoder()

const sign = async (env: Bindings, text: string) => {
  // Both keys go in, so changing either one signs every device out.
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_KEY + env.ADMIN_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const same = async (a: string, b: string) => {
  const [x, y] = await Promise.all([a, b].map((v) => crypto.subtle.digest('SHA-256', enc.encode(v))))
  return crypto.subtle.timingSafeEqual(x, y)
}

/** A short word only the admin page can show, used to pair the alert bot. */
export const pairingWord = async (env: Bindings) => `lisha-${(await sign(env, 'pair')).slice(0, 8)}`

export const signIn = async (c: Ctx, key: string) => {
  const { ADMIN_KEY, SESSION_KEY } = c.env
  // The key is the only lock on the admin, so refuse to run with a guessable one.
  if ((ADMIN_KEY ?? '').length < 20 || (SESSION_KEY ?? '').length < 20) return 'setup'
  const { success } = await c.env.LOGIN_LIMIT.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' })
  if (!success) return 'slow'
  if (!(await same(key, ADMIN_KEY))) return 'wrong'
  const until = String(Date.now() + DAYS * 86_400_000)
  setCookie(c, COOKIE, `${until}.${await sign(c.env, until)}`, {
    prefix: 'host', secure: true, path: '/', httpOnly: true, sameSite: 'Lax', maxAge: DAYS * 86_400,
  })
  return null
}
export const signOut = (c: Ctx) => deleteCookie(c, COOKIE, { prefix: 'host', secure: true, path: '/' })

export const requireAdmin: MiddlewareHandler<App> = async (c, next) => {
  const [until, mac] = (getCookie(c, COOKIE, 'host') ?? '').split('.')
  const ok = mac && (c.env.ADMIN_KEY ?? '').length >= 20 && Number(until) > Date.now() && (await same(mac, await sign(c.env, until)))
  if (!ok) return c.req.method === 'GET' ? c.redirect(`/admin/login?to=${encodeURIComponent(c.req.path)}`) : c.text('Please sign in again.', 401)
  await next()
}

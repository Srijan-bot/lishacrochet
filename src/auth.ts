import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie'
import { sha256 } from 'hono/utils/crypto'
import type { MiddlewareHandler } from 'hono'
import type { App, Bindings, Ctx } from './lib'

const COOKIE = 'lisha_admin'
const DAYS = 60

const clean = (email = '') => email.trim().toLowerCase()
// Without both values the admin stays shut. A short key would make the cookie easy to forge.
const ready = (env: Bindings) => (env.SUPABASE_KEY ?? '').length >= 20 && clean(env.ADMIN_EMAIL) !== ''
// Signs the cookie. Changing the Supabase key or the admin email signs every device out.
const secret = (env: Bindings) => `admin ${env.SUPABASE_KEY} ${clean(env.ADMIN_EMAIL)}`

/** A short word only the admin page can show, used to pair the alert bot. */
export const pairingWord = async (env: Bindings) => `lisha-${(await sha256(`${secret(env)} pair`))!.slice(0, 8)}`

/** Supabase checks the password. Only ADMIN_EMAIL gets in, because strangers may be able to sign up in the same project. */
export const signIn = async (c: Ctx, email: string, password: string) => {
  if (!ready(c.env)) return 'setup'
  const { success } = await c.env.LOGIN_LIMIT.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' })
  if (!success) return 'slow'
  if (clean(email) !== clean(c.env.ADMIN_EMAIL)) return 'wrong'
  const res = await fetch(`${c.env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: c.env.SUPABASE_KEY!, 'content-type': 'application/json' }, body: JSON.stringify({ email: clean(email), password }),
  })
  if (!res.ok) {
    const { error_code } = await res.json<{ error_code?: string }>().catch(() => ({ error_code: undefined }))
    if (error_code === 'invalid_credentials') return 'wrong'
    if (error_code === 'email_not_confirmed') return 'unconfirmed'
    console.error('Supabase refused a sign-in', res.status, error_code)
    return 'down'
  }
  const { user } = await res.json<{ user?: { email?: string } }>()
  if (clean(user?.email) !== clean(c.env.ADMIN_EMAIL)) return 'wrong'
  await setSignedCookie(c, COOKIE, String(Date.now() + DAYS * 86_400_000), secret(c.env), {
    prefix: 'host', secure: true, path: '/', httpOnly: true, sameSite: 'Lax', maxAge: DAYS * 86_400,
  })
  return null
}
export const signOut = (c: Ctx) => deleteCookie(c, COOKIE, { prefix: 'host', secure: true, path: '/' })

export const requireAdmin: MiddlewareHandler<App> = async (c, next) => {
  // The cookie holds the time it ends. A missing or altered one reads as undefined or false.
  const until = ready(c.env) && (await getSignedCookie(c, secret(c.env), COOKIE, 'host'))
  if (!(Number(until) > Date.now())) return c.req.method === 'GET' ? c.redirect(`/admin/login?to=${encodeURIComponent(c.req.path)}`) : c.text('Please sign in again.', 401)
  await next()
}

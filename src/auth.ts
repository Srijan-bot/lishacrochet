import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from 'hono/cookie'
import { sha256 } from 'hono/utils/crypto'
import type { MiddlewareHandler } from 'hono'
import type { Account, App, Bindings, Ctx } from './lib'

const COOKIE = 'lisha_admin'
const DAYS = 60

const clean = (email = '') => email.trim().toLowerCase()
// Without both values the admin stays shut. A short key would make the cookie easy to forge.
const ready = (env: Bindings) => (env.SUPABASE_KEY ?? '').length >= 20 && clean(env.ADMIN_EMAIL) !== ''
// Signs the cookie. Changing the Supabase key or the admin email signs every device out.
const secret = (env: Bindings) => `admin ${env.SUPABASE_KEY} ${clean(env.ADMIN_EMAIL)}`

/** A short word only the admin page can show, used to connect Lisha's own Telegram to the bot. */
export const pairingWord = async (env: Bindings) => ready(env) && `lisha-${(await sha256(`${secret(env)} pair`))!.slice(0, 8)}`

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
  const { user } = await res.json<{ user?: { id?: string; email?: string } }>()
  if (!user?.id || clean(user.email) !== clean(c.env.ADMIN_EMAIL)) return 'wrong'
  await setSignedCookie(c, COOKIE, `${Date.now() + DAYS * 86_400_000} ${user.id}`, secret(c.env), {
    prefix: 'host', secure: true, path: '/', httpOnly: true, sameSite: 'Lax', maxAge: DAYS * 86_400,
  })
  return null
}
export const signOut = (c: Ctx) => deleteCookie(c, COOKIE, { prefix: 'host', secure: true, path: '/' })

// Remembered for a minute, so that not every page waits for Supabase.
const checked = new Map<string, number>()
/** False once the user is deleted, banned or given another email in Supabase. When Supabase does not answer, the signed cookie still counts. */
const stillAdmin = async (env: Bindings, id: string) => {
  if (Date.now() - (checked.get(id) ?? 0) < 60_000) return true
  try {
    const res = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(id)}`, { headers: { apikey: env.SUPABASE_KEY! }, signal: AbortSignal.timeout(4000) })
    if (res.status === 404) return false
    if (!res.ok) throw new Error(`status ${res.status}`)
    const user = await res.json<{ email?: string; banned_until?: string }>()
    if (clean(user.email) !== clean(env.ADMIN_EMAIL) || Date.parse(user.banned_until ?? '') > Date.now()) return false
  } catch (e) {
    console.error('Could not ask Supabase about the admin', e)
    return true
  }
  checked.set(id, Date.now())
  return true
}

export const requireAdmin: MiddlewareHandler<App> = async (c, next) => {
  // The cookie holds the time it ends and the Supabase user. A missing or altered one reads as undefined or false.
  const [until, id] = (ready(c.env) && (await getSignedCookie(c, secret(c.env), COOKIE, 'host')) || '').split(' ')
  if (!id || !(Number(until) > Date.now()) || !(await stillAdmin(c.env, id))) return c.req.method === 'GET' ? c.redirect(`/admin/login?to=${encodeURIComponent(c.req.path)}`) : c.text('Please sign in again.', 401)
  await next()
}

// ---------- Buyers sign in with Google ----------

const ME = 'lisha_me'
const TRIP = 'lisha_google'
const cookie = { prefix: 'host', secure: true, path: '/', httpOnly: true, sameSite: 'Lax' } as const

export const googleReady = (env: Bindings) => !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET
// Changing the Google secret signs every buyer out.
const mySecret = (env: Bindings) => `buyer ${env.GOOGLE_CLIENT_SECRET}`
/** Must be listed, letter for letter, under "Authorized redirect URIs" in the Google console. */
export const googleReturn = (c: Ctx) => `${new URL(c.req.url).origin}/me/google/back`
/** Only pages of this shop, so a link cannot send people on to another website. */
export const shopPath = (v = '') => (/^\/(\w[\w/?=&-]*)?$/.test(v) ? v : '/me')

/** Where to send the buyer to choose their Google account. */
export const googleStart = (c: Ctx, to: string) => {
  const state = crypto.randomUUID()
  setCookie(c, TRIP, `${state} ${to}`, { ...cookie, maxAge: 600 })
  const q = new URLSearchParams({ client_id: c.env.GOOGLE_CLIENT_ID!, redirect_uri: googleReturn(c), response_type: 'code', scope: 'openid email profile', state, nonce: state, prompt: 'select_account' })
  return `${c.env.GOOGLE_API ? `${c.env.GOOGLE_API}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth'}?${q}`
}

type Claims = { iss: string; aud: string; sub: string; exp: number; nonce?: string; email?: string; email_verified?: boolean | string; name?: string; given_name?: string }
const readClaims = (token: string): Claims => {
  const part = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (x) => x.charCodeAt(0))))
}

/** Finishes the sign-in. Returns the page they came from, or null when it did not work. */
export const googleFinish = async (c: Ctx) => {
  const [state, to] = (getCookie(c, TRIP, 'host') ?? '').split(' ')
  deleteCookie(c, TRIP, cookie)
  const { code, state: back } = c.req.query()
  if (!code || !state || back !== state) return null
  const res = await fetch(c.env.GOOGLE_API ? `${c.env.GOOGLE_API}/token` : 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ code, client_id: c.env.GOOGLE_CLIENT_ID!, client_secret: c.env.GOOGLE_CLIENT_SECRET!, redirect_uri: googleReturn(c), grant_type: 'authorization_code' }),
  })
  if (!res.ok) {
    console.error('Google refused a sign-in', res.status, (await res.json<{ error?: string }>().catch(() => null))?.error)
    return null
  }
  // The answer comes straight from Google over HTTPS, so its signature needs no check. What it says does.
  const id = readClaims((await res.json<{ id_token: string }>()).id_token)
  const real = ['https://accounts.google.com', 'accounts.google.com'].includes(id.iss) && id.aud === c.env.GOOGLE_CLIENT_ID && id.exp * 1000 > Date.now() && id.nonce === state
  if (!real || !id.sub || !id.email || String(id.email_verified) !== 'true') return null
  const me = await c.env.DB.prepare('INSERT INTO accounts (google, email, name, link) VALUES (?, ?, ?, ?) ON CONFLICT (google) DO UPDATE SET email = excluded.email RETURNING id')
    .bind(id.sub, id.email.slice(0, 200), (id.given_name || id.name || id.email.split('@')[0]).slice(0, 80), newLink()).first<number>('id')
  await setSignedCookie(c, ME, `${me} ${Date.now() + DAYS * 86_400_000}`, mySecret(c.env), { ...cookie, maxAge: DAYS * 86_400 })
  return shopPath(to)
}
/** A one-time word that connects an account to a Telegram chat. */
export const newLink = () => crypto.randomUUID().replaceAll('-', '')

/** The signed-in buyer, or null. */
export const whoAmI = async (c: Ctx): Promise<Account | null> => {
  const [id, until] = (googleReady(c.env) && (await getSignedCookie(c, mySecret(c.env), ME, 'host')) || '').split(' ')
  if (!id || !(Number(until) > Date.now())) return null
  const me = await c.env.DB.prepare('SELECT *, (SELECT json_group_array(product_id) FROM wishes WHERE account_id = accounts.id) AS wishes FROM accounts WHERE id = ?').bind(Number(id)).first<Omit<Account, 'wishes'> & { wishes: string }>()
  return me && { ...me, wishes: JSON.parse(me.wishes) }
}
export const forgetMe = (c: Ctx) => deleteCookie(c, ME, cookie)
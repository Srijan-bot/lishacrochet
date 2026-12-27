import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { account } from './account'
import { admin } from './admin'
import { whoAmI } from './auth'
import { bot } from './bot'
import { loadSettings } from './lib'
import type { App } from './lib'
import { readPhoto } from './photos'
import { NotFound, shop } from './shop'

const app = new Hono<App>()

app.use(
  secureHeaders({
    // Not 'no-referrer': that makes browsers send "Origin: null" on our own forms, and csrf() would refuse them.
    referrerPolicy: 'same-origin',
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'blob:', 'data:'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
    },
  }),
)
app.use(csrf())
app.use(bodyLimit({ maxSize: 12 * 1024 * 1024 }))

// The pattern lets only plain photo names through, so nobody can reach anything else in the storage.
app.get('/img/:name{[\\w-]+\\.(?:webp|jpg)}', async (c) =>
  (await readPhoto(c.env, c.req.param('name'), c.req.header('if-none-match'))) ?? c.notFound())

app.use(async (c, next) => {
  const [s, me] = await Promise.all([loadSettings(c.env.DB), c.req.path.startsWith('/admin') ? null : whoAmI(c)])
  c.set('s', s)
  c.set('me', me)
  await next()
  // Shop pages may come back instantly with the Back button. Admin pages must not, once signed out.
  c.header('cache-control', c.req.path.startsWith('/admin') ? 'private, no-store' : 'private, no-cache')
})
app.route('/admin', admin)
app.route('/', bot)
app.route('/', shop)
app.route('/', account)
app.notFound((c) => (c.get('s') ? c.html(<NotFound c={c} />, 404) : c.text('Not found', 404)))
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse()
  console.error(err)
  return c.text('Something went wrong on our side. Please go back and try again.', 500)
})

export default app

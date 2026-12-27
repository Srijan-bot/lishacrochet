import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { admin } from './admin'
import { loadSettings } from './lib'
import type { App } from './lib'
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

app.get('/img/:key', async (c) => {
  const obj = await c.env.MEDIA.get(c.req.param('key'), { onlyIf: c.req.raw.headers })
  if (!obj) return c.notFound()
  const headers = new Headers({ etag: obj.httpEtag, 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' })
  obj.writeHttpMetadata(headers)
  return 'body' in obj ? new Response(obj.body, { headers }) : new Response(null, { status: 304, headers })
})

app.use(async (c, next) => {
  c.set('s', await loadSettings(c.env.DB))
  await next()
  // Shop pages may come back instantly with the Back button. Admin pages must not, once signed out.
  c.header('cache-control', c.req.path.startsWith('/admin') ? 'private, no-store' : 'private, no-cache')
})
app.route('/admin', admin)
app.route('/', shop)
app.notFound((c) => (c.get('s') ? c.html(<NotFound c={c} />, 404) : c.text('Not found', 404)))
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse()
  console.error(err)
  return c.text('Something went wrong on our side. Please go back and try again.', 500)
})

export default app

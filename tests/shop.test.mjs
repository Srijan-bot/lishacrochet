// Runs the real Worker on a throwaway local database. Nothing here touches Cloudflare or your own local data.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { samples, sql } from '../seed/samples.mjs'

const PORT = 8799
const SITE = `http://localhost:${PORT}`
const EMAIL = 'lisha@example.com'
const PASSWORD = ' only for tests '
const wrangler = 'node_modules/wrangler/bin/wrangler.js'
const store = mkdtempSync(join(tmpdir(), 'lisha-test-'))
let server
let cookie = ''
let visitor = 0

// Stands in for Supabase Storage: same addresses, same key header, same odd "400 means not found" answer.
const PHOTO_KEY = 'sb_secret_only-for-tests'
const photos = new Map()
let storageWorks = true
const storage = createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  const [, open, name] = req.url.match(/^\/storage\/v1\/object\/(public\/)?products\/?(.*)$/) ?? []
  const answer = (status, headers = {}, data = '') => res.writeHead(status, headers).end(data)
  if (req.url === '/auth/v1/token?grant_type=password' && req.headers.apikey === PHOTO_KEY) {
    const { email, password } = JSON.parse(body)
    // Anyone can have an account here, as in a real project with sign-ups open.
    return password === PASSWORD ? answer(200, {}, JSON.stringify({ user: { email } })) : answer(400, {}, '{"error_code":"invalid_credentials"}')
  }
  if (req.method === 'GET' && open) {
    const photo = photos.get(name)
    if (!photo) return answer(400, {}, '{"statusCode":"404","code":"NoSuchKey"}')
    return req.headers['if-none-match'] === photo.etag ? answer(304, { etag: photo.etag }) : answer(200, { etag: photo.etag, 'content-type': photo.type }, photo.body)
  }
  if (req.headers.apikey !== PHOTO_KEY) return answer(403)
  if (!storageWorks && name?.includes('-s.')) return answer(500)
  if (req.method === 'POST') photos.set(name, { body, type: req.headers['content-type'], etag: `"${name}"` })
  else for (const gone of JSON.parse(body).prefixes) photos.delete(gone)
  answer(200, {}, '{}')
})

before(async () => {
  await new Promise((ok) => storage.listen(0, '127.0.0.1', ok))
  execFileSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', store], { stdio: 'pipe' })
  // Twice in one go, because loading the samples again must not double them.
  writeFileSync(join(store, 'samples.sql'), sql + sql)
  execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', '--local', '--persist-to', store, '--file', join(store, 'samples.sql')], { stdio: 'pipe' })
  server = spawn(process.execPath, [
    wrangler, 'dev', '--port', String(PORT), '--inspector-port', '9339', '--persist-to', store,
    '--var', `ADMIN_EMAIL:${EMAIL}`, '--var', 'TELEGRAM_BOT_TOKEN:',
    '--var', `SUPABASE_URL:http://127.0.0.1:${storage.address().port}`, '--var', `SUPABASE_KEY:${PHOTO_KEY}`,
  ])
  let log = ''
  server.stdout.on('data', (d) => (log += d))
  server.stderr.on('data', (d) => (log += d))
  for (let i = 0; ; i++) {
    if (await fetch(SITE).then((r) => r.ok, () => false)) break
    assert.ok(i < 60, `The server did not start.\n${log}`)
    await new Promise((ok) => setTimeout(ok, 500))
  }
  const res = await post('/admin/login', { email: 'Lisha@Example.com', password: PASSWORD })
  assert.equal(res.status, 303)
  cookie = res.headers.get('set-cookie').split(';')[0]
  await openShop()
})
after(() => {
  if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'pipe' })
  else server.kill()
  storage.close()
  storage.closeAllConnections()
  try {
    rmSync(store, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  } catch {
    // Windows can hold the database file a moment longer. It is only a temporary folder.
  }
})

// Each request comes from its own address, so the rate limits do not mix tests together.
const post = (path, data, headers = {}) => {
  const body = data instanceof FormData || data instanceof Blob ? data : new URLSearchParams(data)
  return fetch(SITE + path, { method: 'POST', redirect: 'manual', body, headers: { origin: SITE, cookie, 'cf-connecting-ip': `10.0.0.${++visitor}`, ...headers } })
}
const page = async (path) => {
  const html = await (await fetch(SITE + path, { headers: { cookie } })).text()
  // Without it, browsers fall back to layout rules from the 1990s.
  assert.ok(html.startsWith('<!DOCTYPE html>'), path)
  return html
}

const openShop = (more = {}) => post('/admin/shop', { telegram: '@lisha_test_shop', delivery: '80', free_above: '1500', hold_hours: '12', headline: 'Hello', occasions: 'Birthday', ...more })
const addPiece = async (title, more = {}) => {
  const res = await post('/admin/pieces/new', { title, price: '500', craft: 'painting', kind: 'one', days: '3', live: '1', ...more })
  assert.equal(res.status, 303)
  const slug = title.toLowerCase().replaceAll(' ', '-')
  return { slug, id: Number((await page('/admin/pieces')).match(new RegExp(`/admin/pieces/(\\d+)"[^]*?<b>${title}</b>`)).at(-1)) }
}
let phones = 9800000000
const buy = (items, more = {}) =>
  post('/order', { name: 'Asha Rao', phone: String(++phones), pincode: '560001', items: JSON.stringify(items), ...more })
const lastOrder = async () => (await page('/admin/orders')).match(/\/admin\/orders\/(\d+)/)[1]
const sendPhoto = (type = 'image/webp') => {
  const body = new FormData()
  for (const size of ['large', 'small']) body.append(size, new Blob([`picture ${size}`], { type }), size)
  return post('/admin/photos', body)
}
const move = (id, from, to) => post(`/admin/orders/${id}/status`, { from, to })
/** Sends a custom order idea, with this many photos. */
const WEBP = 'RIFF\0\0\0\0WEBPVP8 '
const askIdea = (more = {}, shots = [], headers) => {
  const body = new FormData()
  for (const [k, v] of Object.entries({ craft: 'crochet', idea: 'A small grey elephant', name: 'Asha Rao', phone: String(++phones), ...more })) body.append(k, v)
  for (const shot of shots) for (const size of ['large', 'small']) body.append(size, new Blob([shot], { type: 'image/webp' }), size)
  return post('/custom', body, headers)
}
const nextYear = `${new Date().getFullYear() + 1}-06-15`
const offer = (id, more = {}) => post(`/admin/orders/${id}/offer`, { title: 'Grey elephant, 20 cm', price: '900', delivery: '80', advance: '', ready_by: nextYear, includes: 'One small change', ...more })
const seenOn = async (path) => (await page(path)).match(/name="seen" value="([^"]+)"/)?.[1]
const stockOf = async (title) => (await page('/admin/pieces')).split(`<b>${title}</b><small>`)[1].split('</small>')[0]

test('the server sets the price, and Telegram gets the finished order', async () => {
  const p = await addPiece('Price check', { kind: 'stock', stock: '5', price: '400' })
  const res = await buy([{ id: p.id, qty: 2, price: 1 }])
  assert.equal(res.status, 303)
  const html = await page(res.headers.get('location'))
  const link = html.match(/href="(https:\/\/t\.me\/lisha_test_shop\?text=[^"]+)"/)[1]
  const text = new URL(link.replaceAll('&amp;', '&')).searchParams.get('text')
  assert.match(text, /this is my order LC-\d+/)
  assert.match(text, /2 x Price check - Rs 800/)
  assert.match(text, /Total: Rs 880/)
  assert.ok(link.length < 3500)
  assert.ok(html.includes('One step left'))
})

test('two people cannot order the same painting', async () => {
  const p = await addPiece('Only one')
  const results = await Promise.all([1, 2, 3, 4].map(() => buy([{ id: p.id, qty: 1 }])))
  assert.equal(results.filter((r) => r.status === 303).length, 1)
  assert.ok((await page('/p/only-one')).includes('On hold for someone'))
})

test('a wrong phone, PIN code or date is explained and nothing is saved', async () => {
  const p = await addPiece('Careful form', { kind: 'made' })
  const before = await lastOrder()
  for (const [bad, message] of [
    [{ phone: '12345' }, 'should have 10 digits'],
    [{ pincode: '000000' }, 'has 6 digits'],
    [{ needed_by: '2020-01-01' }, 'from today onwards'],
    [{ needed_by: '2099-99-99' }, 'from today onwards'],
    [{ name: '' }, 'tell me your name'],
  ]) {
    const res = await buy([{ id: p.id, qty: 1 }], bad)
    assert.equal(res.status, 400)
    assert.ok((await res.text()).includes(message), message)
  }
  assert.equal(await lastOrder(), before)
})

test('one phone number cannot hold the whole shop', async () => {
  const p = await addPiece('Many wanted', { kind: 'made' })
  const phone = '9811111111'
  for (const status of [303, 303, 303, 429]) assert.equal((await buy([{ id: p.id, qty: 1 }], { phone })).status, status)
})

test('confirming takes stock once, and cancelling puts it back', async () => {
  const p = await addPiece('Stock count', { kind: 'stock', stock: '3' })
  await buy([{ id: p.id, qty: 2 }])
  const id = await lastOrder()
  assert.equal(await stockOf('Stock count'), '3 here, 2 on hold')
  await move(id, 'new', 'talking')
  await Promise.all([move(id, 'talking', 'confirmed'), move(id, 'talking', 'confirmed')])
  assert.equal(await stockOf('Stock count'), '1 here')
  assert.equal((await page(`/admin/orders/${id}`)).split('Moved to: Confirmed').length - 1, 1)
  await move(id, 'confirmed', 'cancelled')
  assert.equal(await stockOf('Stock count'), '3 here')
  for (const to of ['cancelled', 'new', 'delivered']) assert.equal((await move(id, 'cancelled', to)).status, 400)
  assert.equal(await stockOf('Stock count'), '3 here')
})

test('the bag shares one stock between colours of the same piece', async () => {
  const p = await addPiece('Two colours', { kind: 'stock', stock: '3', price: '100', option_values: 'Pink, Yellow' })
  const lines = async (pink, yellow) =>
    (await post('/bag/lines', new Blob([JSON.stringify([{ id: p.id, choice: 'Pink', qty: pink }, { id: p.id, choice: 'Yellow', qty: yellow }])]))).text()
  const full = await lines(2, 1)
  assert.equal(full.match(/data-step="1"[^>]*disabled/g).length, 2)
  assert.equal((await lines(1, 1)).match(/data-step="1"[^>]*disabled/g), null)
  const items = JSON.parse(full.match(/name="items"[^>]*value="([^"]+)"/)[1].replaceAll('&quot;', '"'))
  assert.equal((await buy(items)).status, 303)
  assert.equal(await stockOf('Two colours'), '3 here, 3 on hold')
})

test('an order cannot be confirmed when its piece is gone', async () => {
  const p = await addPiece('Sold at a fair')
  await buy([{ id: p.id, qty: 1 }])
  const id = await lastOrder()
  await post(`/admin/pieces/${p.id}`, { title: 'Sold at a fair', price: '500', craft: 'painting', kind: 'one', sold: '1', live: '1' })
  await move(id, 'new', 'talking')
  assert.match((await move(id, 'talking', 'confirmed')).headers.get('location'), /said=stock/)
  assert.ok((await page(`/admin/orders/${id}`)).includes('>To confirm<'))
})

test('ordering closes while Lisha is away or has no Telegram username', async () => {
  const p = await addPiece('Closed shop', { kind: 'made' })
  for (const closed of [{ away: '1' }, { telegram: '' }]) {
    await openShop(closed)
    assert.equal((await buy([{ id: p.id, qty: 1 }])).status, 400)
  }
  await openShop()
  assert.equal((await buy([{ id: p.id, qty: 1 }])).status, 303)
})

test('the admin is locked, and other websites cannot use it', async () => {
  const noCookie = { cookie: '' }
  const get = await fetch(`${SITE}/admin/orders`, { redirect: 'manual' })
  assert.equal(get.headers.get('location'), '/admin/login?to=%2Fadmin%2Forders')
  assert.equal((await post('/admin/shop', { headline: 'x' }, noCookie)).status, 401)
  assert.equal((await post('/admin/login', { email: EMAIL, password: 'wrong' }, noCookie)).status, 401)
  const stranger = await post('/admin/login', { email: 'stranger@example.com', password: PASSWORD }, noCookie)
  assert.equal(stranger.status, 401)
  assert.equal(stranger.headers.get('set-cookie'), null)
  assert.equal((await post('/admin/shop', { headline: 'x' }, { cookie: cookie.replace(/.$/, (c) => (c === '0' ? '1' : '0')) })).status, 401)
  assert.equal((await post('/admin/shop', { headline: 'x' }, { origin: 'https://example.com' })).status, 403)
  const next = await post('/admin/login', { email: EMAIL, password: PASSWORD, to: '//example.com' }, noCookie)
  assert.equal(next.headers.get('location'), '/admin')
  const same = { 'cf-connecting-ip': '10.9.9.9' }
  let last
  for (let i = 0; i < 8; i++) last = await post('/admin/login', { email: EMAIL, password: 'wrong' }, { ...noCookie, ...same })
  assert.ok((await last.text()).includes('Too many tries'))
})

test('photos upload, load from the cache, and stay while an order shows them', async () => {
  assert.equal((await sendPhoto('image/svg+xml')).status, 400)
  const { src } = await (await sendPhoto()).json()
  const first = await fetch(SITE + src)
  assert.equal(first.headers.get('content-type'), 'image/webp')
  await first.text()
  assert.equal((await fetch(SITE + src, { headers: { 'if-none-match': first.headers.get('etag') } })).status, 304)
  assert.equal(photos.size, 2)
  for (const path of ['/img/missing.webp', '/img/..%2F..%2Fbucket', '/img/notes.txt']) assert.equal((await fetch(SITE + path)).status, 404)

  storageWorks = false
  const failed = await sendPhoto()
  assert.equal(failed.status, 502)
  assert.match((await failed.json()).error, /did not accept/)
  storageWorks = true
  assert.equal((await post('/admin/photos', new FormData(), { cookie: '' })).status, 401)

  const p = await addPiece('With photo', { images: JSON.stringify([src]) })
  await buy([{ id: p.id, qty: 1 }])
  await post(`/admin/pieces/${p.id}`, { title: 'With photo', price: '500', craft: 'painting', kind: 'one', images: '[]' })
  assert.equal((await fetch(SITE + src)).status, 200)
  assert.match((await post(`/admin/pieces/${p.id}/remove`, {})).headers.get('location'), /said=used/)

  const loose = await (await sendPhoto()).json()
  const q = await addPiece('No orders', { images: JSON.stringify([loose.src]) })
  assert.equal(photos.has(loose.src.slice(5)), true)
  await post(`/admin/pieces/${q.id}/remove`, {})
  assert.equal((await fetch(SITE + loose.src)).status, 404)
  assert.equal([...photos.keys()].some((name) => name.startsWith(loose.src.slice(5, -5))), false)
})

test("a buyer's words are shown as text, never as code", async () => {
  const p = await addPiece('Safe words', { kind: 'made' })
  const res = await buy([{ id: p.id, qty: 1 }], { name: '<script>x</script>', message: '<img src=x>' })
  assert.ok(!(await page(res.headers.get('location'))).includes('<script>x'))
  const admin = await page(`/admin/orders/${await lastOrder()}`)
  assert.ok(!admin.includes('<script>x') && !admin.includes('<img src=x>'))
})

test('a painted bottle gets its own shelf and keeps its kind when edited', async () => {
  const p = await addPiece('Blue bottle', { craft: 'decor', kind: 'stock', stock: '2' })
  assert.ok((await page('/shop/decor')).includes('Blue bottle'))
  assert.ok(!(await page('/shop/paintings')).includes('Blue bottle'))
  assert.match(await page(`/admin/pieces/${p.id}`), /value="decor" name="craft" checked/)
})

test('a custom order goes from idea to price to yes to confirmed', async () => {
  const like = await addPiece('Bunny to copy')
  const before = photos.size
  const res = await askIdea({ like: like.slug, size: 'Like a mug', budget: 'Not sure, tell me', colours: 'grey and pink' }, [WEBP, WEBP])
  const [, path] = res.headers.get('location').match(/^(\/o\/\w+)\?sent=all$/)
  assert.equal(photos.size, before + 4)
  let mine = await page(path)
  assert.ok(mine.includes('A small grey elephant') && mine.includes('Bunny to copy'))
  const text = new URL(mine.match(/href="(https:\/\/t\.me\/lisha_test_shop\?text=[^"]+)"/)[1].replaceAll('&amp;', '&')).searchParams.get('text')
  assert.match(text, /could you make this for me\? My request is LC-\d+/)
  assert.match(text, /Colours: grey and pink/)

  const id = await lastOrder()
  assert.ok((await page('/admin')).includes('Needs your price'))
  assert.ok((await page('/admin/orders?status=custom')).includes(`/admin/orders/${id}`))
  assert.match((await offer(id, { price: '0' })).headers.get('location'), /said=offer$/)
  assert.match((await offer(id, { ready_by: '2020-01-01' })).headers.get('location'), /said=offer$/)
  assert.match((await offer(id)).headers.get('location'), /said=offered/)
  assert.match((await move(id, 'talking', 'confirmed')).headers.get('location'), /said=no_yes/)

  // A price that changed while they were reading needs a new yes.
  const old = await seenOn(path)
  await offer(id, { price: '1100' })
  assert.match((await post(`${path}/yes`, { seen: old })).headers.get('location'), /changed/)
  assert.match((await post(`${path}/yes`, { seen: '' })).headers.get('location'), /changed/)
  const seen = await seenOn(path)
  await Promise.all([1, 2].map(() => post(`${path}/yes`, { seen })))
  mine = await page(path)
  assert.ok(mine.includes('You said yes') && mine.includes('₹590'))
  assert.equal((await page(`/admin/orders/${id}`)).split('The buyer said yes').length - 1, 1)

  assert.match((await move(id, 'talking', 'confirmed')).headers.get('location'), /said=moved$/)
  assert.match(await page(`/admin/orders/${id}`), /name="paid" value="590"/)
  assert.match((await offer(id, { price: '5' })).headers.get('location'), /said=offer_late/)
  await post(`/admin/orders/${id}/edit`, { paid: '590', tracking: 'AB1' })
  assert.ok((await page(path)).includes('₹1,180'), 'the agreed total stays')
})

test('a closed request forgets the photos but not the piece it was like', async () => {
  const { src } = await (await sendPhoto()).json()
  const like = await addPiece('Keeps its photo', { images: JSON.stringify([src]) })
  const before = photos.size
  await askIdea({ like: like.slug }, [WEBP])
  const id = await lastOrder()
  assert.equal(photos.size, before + 2)
  await move(id, 'new', 'cancelled')
  assert.equal(photos.size, before)
  assert.equal((await fetch(SITE + src)).status, 200)
})

test('an idea is saved even when its photos are not', async () => {
  const before = photos.size
  assert.match((await askIdea({}, ['<svg onload=x>'])).headers.get('location'), /sent=text/)
  storageWorks = false
  const res = await askIdea({}, [WEBP])
  storageWorks = true
  assert.match(res.headers.get('location'), /sent=text/)
  assert.ok((await page(res.headers.get('location'))).includes('Your photos did not come through'))
  assert.equal(photos.size, before)
})

test('custom requests are checked, limited and can be paused', async () => {
  const before = await lastOrder()
  for (const bad of [{ craft: 'cake' }, { idea: 'x' }, { name: '' }, { phone: '123' }, { needed_by: '2020-01-01' }]) assert.equal((await askIdea(bad)).status, 400)
  assert.equal((await askIdea({ website: 'spam' })).status, 400)
  await openShop({ custom_off: '1' })
  assert.equal((await askIdea()).status, 400)
  assert.ok(!(await page('/p/careful-form')).includes('/custom?like='))
  await openShop({ custom_crochet: '450' })
  assert.equal(await lastOrder(), before)
  assert.ok((await page('/custom')).includes('from ₹450'))
  // Coming from a piece, its kind is already known, so the page does not ask.
  const form = await page('/custom?like=careful-form')
  assert.ok(form.includes('Something like') && form.includes('type="hidden" name="craft" value="painting"') && !form.includes('What shall I make?'))
  const phone = '9822222222'
  for (const status of [303, 303, 303, 429]) assert.equal((await askIdea({ phone })).status, status)
  const res = await askIdea({ idea: '<script>x</script>', name: '<b>A</b>' })
  assert.ok(!(await page(res.headers.get('location'))).includes('<script>x'))
  assert.ok(!(await page(`/admin/orders/${await lastOrder()}`)).includes('<script>x'))
})

test('Lisha can add a custom order herself and note a yes from the chat', async () => {
  assert.equal((await post('/admin/orders/new', { name: 'Meera', phone: '1', idea: 'A blue vase' })).status, 400)
  const res = await post('/admin/orders/new', { name: 'Meera', phone: '9833333333', craft: 'decor', idea: 'A blue vase' })
  const path = res.headers.get('location').split('?')[0]
  await post(`${path}/offer`, { title: 'Blue vase', price: '600', ready_by: nextYear })
  const admin = await page(path)
  assert.match(admin, /href="sms:\+?919833333333/)
  assert.match((await post(`${path}/yes`, { seen: await seenOn(path) })).headers.get('location'), /said=agreed/)
  assert.ok((await page('/admin')).includes('Waiting for their payment'))
})

// The last test, because it empties the shop of samples.
test('samples fill the shop, turn real with her own photo, and go away for good', async () => {
  const rows = async (show) => [...(await page(`/admin/pieces?show=${show}`)).matchAll(/<li[^>]*><a href="\/admin\/pieces\/(\d+)"[^]*?<b>([^<]+)<\/b>/g)].map(([, id, title]) => ({ id, title }))
  const idOf = async (title) => (await rows('samples')).find((r) => r.title === title).id
  assert.equal((await rows('samples')).length, samples.length)
  for (const name of new Set(samples.flatMap((p) => p.pics))) for (const size of ['', '-s']) assert.ok(existsSync(`public/samples/${name}${size}.webp`), name)
  const bottle = await page('/p/flower-garden-bottle')
  assert.equal(bottle.match(/id="pic-\d"/g).length, 3)
  assert.equal(bottle.match(/name="choice"/g).length, 3)

  // One photo per choice, so the order shows the yellow bottle and not the first one.
  const yellow = (await buy([{ id: Number(await idOf('Flower garden bottle')), qty: 1, choice: 'Yellow' }])).headers.get('location')
  assert.ok((await page(yellow)).includes('/samples/gardenyellow-s.webp'))

  // The version in the address makes browsers fetch new styles after every update.
  const [, css] = bottle.match(/href="(\/shop\.css\?v=\w{8})"/)
  assert.equal((await fetch(SITE + css)).headers.get('content-type'), 'text/css; charset=utf-8')

  // Removing a sample that someone ordered while testing really deletes it, and the order stays readable.
  const lamp = await idOf('Painted diyas, set of four')
  const order = (await buy([{ id: Number(lamp), qty: 2, choice: 'Warm' }])).headers.get('location')
  assert.match((await post(`/admin/pieces/${lamp}/remove`, {})).headers.get('location'), /said=removed/)
  assert.equal((await fetch(`${SITE}/p/painted-diyas-set-of-four`)).status, 404)
  assert.ok((await page(order)).includes('Painted diyas, set of four'))

  const save = (id, title, images) => post(`/admin/pieces/${id}`, { title, price: '650', craft: 'decor', kind: 'one', live: '1', images: JSON.stringify(images) })
  const jar = await idOf('Stained glass jar lantern')
  await save(jar, 'Stained glass jar lantern', ['/samples/lantern.webp'])
  assert.ok((await rows('samples')).some((r) => r.id === jar), 'a new price alone keeps it a sample')
  const { src } = await (await sendPhoto()).json()
  await save(jar, 'My own jar', ['/samples/lantern.webp', src])
  const mine = await page('/p/my-own-jar')
  assert.ok(mine.includes(src) && !mine.includes('lantern.webp') && !mine.includes('This is a sample piece'))

  await post('/admin/pieces/remove-samples', {})
  assert.equal((await rows('samples')).length, 0)
  assert.deepEqual((await rows('decor')).map((r) => r.title), ['Blue bottle', 'My own jar'])
})

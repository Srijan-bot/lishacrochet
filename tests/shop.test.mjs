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

// Stands in for Telegram. Every message the bot sends lands in this list.
const TOKEN = '42:only-for-tests'
const telegram = []
let telegramWorks = true
// The admin's user in Supabase. The next sign-in gets the last one.
const users = new Map([['user-1', { email: EMAIL }]])
// Stands in for Google. The next sign-in gets these facts.
let google = {}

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
  if (req.url.startsWith(`/bot${TOKEN}/`)) {
    if (!telegramWorks) return answer(403, {}, '{"ok":false,"description":"bot was blocked by the user"}')
    const data = JSON.parse(body)
    telegram.push({ method: req.url.split('/').at(-1), chat: data.chat_id, ...data })
    return answer(200, {}, JSON.stringify({ ok: true, result: { username: 'lisha_test_bot' } }))
  }
  if (req.url === '/token') {
    const sent = new URLSearchParams(body.toString())
    if (sent.get('code') !== 'good' || sent.get('client_secret') !== 'google-secret') return answer(400, {}, '{"error":"invalid_grant"}')
    const claims = { iss: 'https://accounts.google.com', aud: 'google-id', exp: Date.now() / 1000 + 600, email_verified: true, ...google }
    return answer(200, {}, JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }))
  }
  if (req.url === '/auth/v1/token?grant_type=password' && req.headers.apikey === PHOTO_KEY) {
    const { email, password } = JSON.parse(body)
    // Anyone can have an account here, as in a real project with sign-ups open.
    return password === PASSWORD ? answer(200, {}, JSON.stringify({ user: { id: [...users.keys()].at(-1), email } })) : answer(400, {}, '{"error_code":"invalid_credentials"}')
  }
  if (req.url.startsWith('/auth/v1/admin/users/') && req.headers.apikey === PHOTO_KEY) {
    const user = users.get(req.url.split('/').at(-1))
    return user ? answer(user.status ?? 200, {}, JSON.stringify(user)) : answer(404, {}, '{"error_code":"user_not_found"}')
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
    '--var', `ADMIN_EMAIL:${EMAIL}`, '--var', `TELEGRAM_BOT_TOKEN:${TOKEN}`, '--var', `TELEGRAM_API:http://127.0.0.1:${storage.address().port}`,
    '--var', 'GOOGLE_CLIENT_ID:google-id', '--var', 'GOOGLE_CLIENT_SECRET:google-secret', '--var', `GOOGLE_API:http://127.0.0.1:${storage.address().port}`,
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
const page = async (path, as = cookie) => {
  const html = await (await fetch(SITE + path, { headers: { cookie: as } })).text()
  // Without it, browsers fall back to layout rules from the 1990s.
  assert.ok(html.startsWith('<!DOCTYPE html>'), path)
  return html
}

const openShop = (more = {}) => post('/admin/shop', { telegram: '@lisha_test_shop', upi_id: 'lisha@testbank', upi_name: 'Lisha Test', delivery: '80', free_above: '1500', hold_hours: '12', headline: 'Hello', occasions: 'Birthday', ...more })
const addPiece = async (title, more = {}) => {
  const res = await post('/admin/pieces/new', { title, price: '500', craft: 'painting', kind: 'one', days: '3', live: '1', ...more })
  assert.equal(res.status, 303)
  const slug = title.toLowerCase().replaceAll(' ', '-')
  return { slug, id: Number((await page('/admin/pieces')).match(new RegExp(`/admin/pieces/(\\d+)"[^]*?<b>${title}</b>`)).at(-1)) }
}
let phones = 9800000000
const buy = (items, more = {}) =>
  post('/order', { name: 'Asha Rao', phone: String(++phones), address: '12 Rose Street, Bengaluru', pincode: '560001', items: JSON.stringify(items), ...more })
const lastOrder = async () => (await page('/admin/orders')).match(/\/admin\/orders\/(\d+)/)[1]
const pathOf = (res) => res.headers.get('location').split('?')[0]
const said = (res) => res.headers.get('location').match(/said=(\w+)/)?.[1]
let refs = 400000000000
const newRef = () => String(++refs)
/** The buyer says "I have paid". */
const claim = (path, ref = newRef()) => post(`${path}/paid`, { ref })
/** Lisha types what she saw in her bank. */
const money = (id, amount, seen = 0) => post(`/admin/orders/${id}/money`, { amount, seen })
const ship = (id, more = {}) => post(`/admin/orders/${id}/ship`, { courier: 'India Post', tracking: 'EA123456789IN', ...more })
/** What someone writes to the bot. */
const write = (chat, text, headers = { 'x-telegram-bot-api-secret-token': hook }) =>
  fetch(`${SITE}/bot`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ message: { chat: { id: chat, type: 'private' }, from: { username: 'someone_nice' }, text } }) })
let hook = ''
const heard = (chat) => telegram.filter((m) => String(m.chat) === String(chat)).map((m) => m.text)
/** Some messages leave after the page has answered. */
const until = async (check) => {
  for (let i = 0; i < 50; i++) {
    const found = check()
    if (found) return found
    await new Promise((ok) => setTimeout(ok, 100))
  }
  assert.fail(`Did not happen: ${check}`)
}
const connect = async () => {
  assert.equal(said(await post('/admin/shop/bot', {})), 'bot')
  hook = telegram.find((m) => m.method === 'setWebhook').secret_token
}
const sendPhoto = (type = 'image/webp') => {
  const body = new FormData()
  for (const size of ['large', 'small']) body.append(size, new Blob([`picture ${size}`], { type }), size)
  return post('/admin/photos', body)
}
const move = (id, from, to) => post(`/admin/orders/${id}/status`, { from, to })
/** Sends a custom order idea, with this many photos. */
const WEBP = 'RIFF\0\0\0\0WEBPVP8 '
const askIdea = (more = {}, shots = [], headers, to = '/custom') => {
  const body = new FormData()
  for (const [k, v] of Object.entries({ craft: 'crochet', idea: 'A small grey elephant', name: 'Asha Rao', phone: String(++phones), ...more })) body.append(k, v)
  for (const shot of shots) for (const size of ['large', 'small']) body.append(size, new Blob([shot], { type: 'image/webp' }), size)
  return post(to, body, headers)
}
const nextYear = `${new Date().getFullYear() + 1}-06-15`
const offer = (id, more = {}) => post(`/admin/orders/${id}/offer`, { title: 'Grey elephant, 20 cm', price: '900', delivery: '80', advance: '', ready_by: nextYear, includes: 'One small change', ...more })
const seenOn = async (path) => (await page(path)).match(/name="seen" value="([^"]+)"/)?.[1]
const stockOf = async (title) => (await page('/admin/pieces')).split(`<b>${title}</b><small>`)[1].split('</small>')[0]

test('the server sets the price, and the order page shows how to pay it', async () => {
  const p = await addPiece('Price check', { kind: 'stock', stock: '5', price: '400' })
  const res = await buy([{ id: p.id, qty: 2, price: 1 }])
  assert.equal(res.status, 303)
  const html = await page(pathOf(res))
  const id = await lastOrder()
  // The date in India as ddmmyyyy, then the order number, as one number in hexadecimal.
  const [y, m, d] = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10).split('-')
  const code = Number(d + m + y + id).toString(16).toUpperCase()
  const link = new URL(html.match(/href="(upi:[^"]+)"/)[1].replaceAll('&amp;', '&'))
  assert.deepEqual(Object.fromEntries(link.searchParams), { pa: 'lisha@testbank', pn: 'Lisha Test', am: '880.00', cu: 'INR', tn: `Order ${code}` })
  assert.ok(html.includes('Pay ₹880 to confirm your order') && html.includes('Pay ₹880 with my UPI app') && html.includes('lisha@testbank') && !html.includes('<figure'))
  // Anyone with the link can open this page, so it does not show where the buyer lives.
  assert.ok(!html.includes('Rose Street'))
  assert.ok((await page(`/admin/orders/${id}`)).includes('12 Rose Street'))
  assert.ok((await page(`/admin/orders?q=${code}`)).includes(`/admin/orders/${id}"`))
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
    [{ address: 'x' }, 'write the full address'],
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
  assert.equal((await move(id, 'new', 'confirmed')).status, 400, 'nothing is confirmed without money')
  await Promise.all([money(id, 1080), money(id, 1080)])
  assert.equal(await stockOf('Stock count'), '1 here')
  const admin = await page(`/admin/orders/${id}`)
  assert.equal(admin.split('Moved to: Confirmed').length - 1, 1)
  assert.equal(admin.split('₹1,080 received').length - 1, 1)
  await move(id, 'confirmed', 'cancelled')
  assert.equal(await stockOf('Stock count'), '3 here')
  for (const to of ['cancelled', 'new', 'delivered']) assert.equal((await move(id, 'cancelled', to)).status, 400)
  assert.equal(await stockOf('Stock count'), '3 here')

  // The money has to go back, and is noted once.
  assert.ok((await page('/admin')).includes('Send money back'))
  await Promise.all([1, 2].map(() => post(`/admin/orders/${id}/refund`, { seen: '0', amount: '1080', ref: 'R1' })))
  assert.equal((await page(`/admin/orders/${id}`)).split('₹1,080 sent back').length - 1, 1)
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

test('an order cannot be confirmed when its piece is gone, but its money is noted', async () => {
  const p = await addPiece('Sold at a fair')
  const path = pathOf(await buy([{ id: p.id, qty: 1 }]))
  const id = await lastOrder()
  const save = (more) => post(`/admin/pieces/${p.id}`, { title: 'Sold at a fair', price: '500', craft: 'painting', kind: 'one', live: '1', ...more })
  await save({ sold: '1' })
  assert.equal(said(await money(id, 580)), 'stock')
  assert.ok((await page(`/admin/orders/${id}`)).includes('Paid, but not enough pieces left'))
  const mine = await page(path)
  assert.ok(mine.includes('Your payment is here') && !mine.includes('upi://'))
  await save({ sold: '' })
  await move(id, 'new', 'confirmed')
  assert.ok((await page(path)).includes('Your order is confirmed'))
})

test('a normal order goes from bot message to payment to tracking number', async () => {
  await connect()
  const settings = await page('/admin/shop')
  const word = settings.match(/start=(lisha-\w+)/)[1]
  await write(1, `/start ${word}`)
  assert.match(heard(1)[0], /Hello Lisha/)

  const p = await addPiece('Whole road', { kind: 'stock', stock: '9' })
  const path = pathOf(await buy([{ id: p.id, qty: 1 }]))
  const id = await lastOrder()
  await until(() => heard(1).some((x) => x.startsWith('New order')))
  const start = (await page(path)).match(/t\.me\/lisha_test_bot\?start=(\w+)/)[1]
  await write(77, `/start ${start}`)
  const pay = telegram.at(-1)
  assert.equal(pay.method, 'sendMessage')
  assert.match(pay.text, /Amount: ₹580\nUPI ID: lisha@testbank/)
  assert.equal(pay.reply_markup.inline_keyboard[0][0].text, 'Pay ₹580')
  assert.match(pay.reply_markup.inline_keyboard[0][0].url, /\/o\/\w{32}$/)

  // A forwarded button does not take the order's news away.
  await write(88, `/start ${start}`)
  assert.match(heard(88)[0], /another Telegram account/)

  await write(77, '4111 2222 3333')
  assert.match(heard(77).at(-1), /checking my bank/)
  assert.ok(heard(1).some((x) => x.includes('Check your bank for ₹580\nReference 411122223333')))
  assert.equal(said(await move(id, 'new', 'cancelled')), 'check_first')
  assert.equal(said(await money(id, 580)), 'told')
  const code = (await page(path)).match(/Order ([0-9A-F]+) \|/)[1]
  assert.match(heard(77).at(-1), new RegExp(`Order ${code}\\n\\nYour order is confirmed`))

  assert.equal(said(await ship(id, { tracking: '' })), 'ship')
  assert.equal(said(await ship(id, { tracking_url: 'javascript:alert(1)' })), 'ship')
  assert.equal((await move(id, 'confirmed', 'sent')).status, 400, 'sending needs a tracking number')
  assert.equal(said(await ship(id, { tracking_url: 'https://example.com/EA1' })), 'told')
  assert.match(heard(77).at(-1), /on its way[^]*EA123456789IN[^]*https:\/\/example\.com\/EA1/)
  const mine = await page(path)
  assert.ok(mine.includes('EA123456789IN') && mine.includes('href="https://example.com/EA1"'))
  await write(77, '/orders')
  assert.match(heard(77).at(-1), /On its way\nWhole road/)
  await move(id, 'sent', 'delivered')
  assert.match(heard(77).at(-1), /has arrived/)
})

test('only Telegram can speak to the bot', async () => {
  const before = telegram.length
  assert.equal((await write(5, '/orders', {})).status, 403)
  assert.equal((await write(5, '/orders', { 'x-telegram-bot-api-secret-token': 'guess' })).status, 403)
  await write(5, '/start false')
  assert.match(heard(5)[0], /cannot find that order/)
  assert.equal(telegram.length, before + 1)
})

test('when Telegram cannot reach a buyer, Lisha sees it and gets the words to send', async () => {
  const p = await addPiece('No bot', { kind: 'made' })
  const path = pathOf(await buy([{ id: p.id, qty: 1 }]))
  const id = await lastOrder()
  await write(90, `/start ${path.slice(3)}`)
  telegramWorks = false
  assert.equal(said(await money(id, 580)), 'untold')
  telegramWorks = true
  assert.ok((await page('/admin')).includes('Tell these buyers'))
  const admin = await page(`/admin/orders/${id}`)
  assert.match(admin, /https:\/\/wa\.me\/91\d{10}\?text=Order/)
  assert.ok(admin.includes('Your order is confirmed'))
  await post(`/admin/orders/${id}/told`, {})
  assert.ok(!(await page(`/admin/orders/${id}`)).includes('I told them'))
})

test('a reference number counts once, and money that is short or missing is asked for again', async () => {
  const p = await addPiece('Paying', { kind: 'stock', stock: '9' })
  const first = pathOf(await buy([{ id: p.id, qty: 1 }]))
  const id = await lastOrder()
  for (const bad of ['12345', '1234567890123', 'paid']) assert.match((await claim(first, bad)).headers.get('location'), /note=ref/)
  const ref = newRef()
  await Promise.all([claim(first, ref), claim(first, ref)])
  assert.ok((await page(first)).includes('checking my bank'))
  assert.ok((await page(`/admin/orders/${id}`)).includes(ref))
  const second = pathOf(await buy([{ id: p.id, qty: 1 }]))
  assert.match((await claim(second, ref)).headers.get('location'), /note=used/)

  // Too little: the pieces stay held and only the rest is asked for.
  await money(id, 500)
  assert.ok((await page(first)).includes('₹80 is still missing'))
  assert.equal(said(await money(id, 80)), 'moved_already', 'an old page must not add money')
  await money(id, 80, 500)
  assert.ok((await page(first)).includes('Your order is confirmed'))

  // Not found: they can try again, but not for ever.
  const other = Number(id) + 1
  for (let i = 0; i < 3; i++) {
    const wrong = newRef()
    await claim(second, wrong)
    assert.equal(said(await post(`/admin/orders/${other}/missing`, { ref: 'old page' })), 'moved_already')
    await post(`/admin/orders/${other}/missing`, { ref: wrong })
    assert.ok((await page(second)).includes(i ? 'no longer held' : 'could not find your payment'))
  }
  assert.match((await claim(second)).headers.get('location'), /note=stop/)
})

test('an ended hold can be taken again only while the piece is free', async () => {
  const p = await addPiece('Late payer')
  const path = pathOf(await buy([{ id: p.id, qty: 1 }]))
  const id = await lastOrder()
  // Two payments that were not there end the hold at once.
  for (let i = 0; i < 2; i++) {
    const ref = newRef()
    await claim(path, ref)
    await post(`/admin/orders/${id}/missing`, { ref })
  }
  assert.ok((await page(path)).includes('Hold them again') && (await page('/p/late-payer')).includes('data-buy='))
  assert.ok(!(await post(`${path}/hold`, {})).headers.get('location').includes('taken'))
  assert.ok((await page('/p/late-payer')).includes('On hold for someone'))
  const ref = newRef()
  await claim(path, ref)
  await post(`/admin/orders/${id}/missing`, { ref })
  assert.equal((await buy([{ id: p.id, qty: 1 }])).status, 303)
  assert.match((await post(`${path}/hold`, {})).headers.get('location'), /note=taken/)
})

test('contact links show at the bottom of every page', async () => {
  await openShop({ instagram: 'https://www.instagram.com/some.maker/?hl=en', threads: '@some.maker', youtube: 'https://www.youtube.com/@some-maker1', email: 'hello@example.com' })
  const html = await page('/')
  assert.ok(html.includes('href="https://www.threads.com/@some.maker"') && html.includes('href="https://www.youtube.com/@some-maker1"'))
  assert.ok(html.includes('href="https://www.instagram.com/some.maker/"') && html.includes('href="mailto:hello@example.com"'))
  await openShop({ instagram: 'javascript:alert(1)', threads: 'https://example.com/@me', youtube: 'https://www.youtube.com/channel/UC123', email: 'no email' })
  const bare = await page('/')
  assert.ok(!bare.includes('instagram.com') && !bare.includes('threads.com') && !bare.includes('youtube.com') && !bare.includes('mailto:'))
  await openShop()
})

test('ordering closes while Lisha is away or has no UPI ID', async () => {
  const p = await addPiece('Closed shop', { kind: 'made' })
  for (const closed of [{ away: '1' }, { upi_id: '' }]) {
    await openShop(closed)
    assert.equal((await buy([{ id: p.id, qty: 1 }])).status, 400)
  }
  await openShop()
  assert.equal(said(await openShop({ upi_id: 'not a upi id' })), 'upi')
  assert.ok((await page('/admin/shop')).includes('value="lisha@testbank"'), 'a typo keeps the old one')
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

test('an admin removed in Supabase loses access on devices that are signed in', async () => {
  const visit = async (id, change) => {
    users.set(id, { email: EMAIL })
    const res = await post('/admin/login', { email: EMAIL, password: PASSWORD }, { cookie: '' })
    assert.equal(res.status, 303)
    change(id)
    const got = await fetch(`${SITE}/admin`, { redirect: 'manual', headers: { cookie: res.headers.get('set-cookie').split(';')[0] } })
    users.delete(id)
    return got.status
  }
  assert.equal(await visit('user-2', () => {}), 200)
  assert.equal(await visit('user-3', (id) => users.delete(id)), 302, 'deleted')
  assert.equal(await visit('user-4', (id) => users.set(id, { email: EMAIL, banned_until: '2999-01-01T00:00:00Z' })), 302, 'banned')
  assert.equal(await visit('user-5', (id) => users.set(id, { email: 'other@example.com' })), 302, 'another email')
  assert.equal(await visit('user-6', (id) => users.set(id, { status: 500 })), 200, 'Supabase is down')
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

test('a custom order goes from idea to price to yes, in two payments', async () => {
  const like = await addPiece('Bunny to copy')
  const before = photos.size
  const res = await askIdea({ like: like.slug, size: 'Like a mug', budget: 'Not sure, tell me', colours: 'grey and pink' }, [WEBP, WEBP])
  const [, path] = res.headers.get('location').match(/^(\/o\/\w+)\?sent$/)
  assert.equal(photos.size, before + 4)
  const mine = await page(path)
  assert.ok(mine.includes('A small grey elephant') && mine.includes('Bunny to copy') && !mine.includes('upi://'))
  const id = await lastOrder()
  await write(120, `/start ${path.slice(3)}`)
  assert.ok((await page('/admin')).includes('Needs your price'))
  assert.ok((await page('/admin/orders?status=custom')).includes(`/admin/orders/${id}`))
  assert.equal(said(await offer(id, { price: '0' })), 'offer')
  assert.equal(said(await offer(id, { ready_by: '2020-01-01' })), 'offer')
  assert.equal(said(await offer(id)), 'told')
  assert.match(heard(120).at(-1), /I can make it for ₹980/)
  assert.equal((await move(id, 'talking', 'confirmed')).status, 400)
  await claim(path)
  assert.ok((await page(path)).includes('Yes, make it for'), 'nobody can pay before saying yes')

  // A price that changed while they were reading needs a new yes.
  const old = await seenOn(path)
  await offer(id, { price: '1100' })
  assert.match((await post(`${path}/yes`, { seen: old })).headers.get('location'), /changed/)
  assert.match((await post(`${path}/yes`, { seen: '' })).headers.get('location'), /changed/)
  const seen = await seenOn(path)
  await Promise.all([1, 2].map(() => post(`${path}/yes`, { seen })))
  assert.ok((await page(path)).includes('Pay ₹590 by UPI now, and the other ₹590 when it is ready'))
  assert.equal((await page(`/admin/orders/${id}`)).split('The buyer said yes').length - 1, 1)
  assert.match((await post(`${path}/address`, { address: 'short', pincode: '560001' })).headers.get('location'), /note=address/)
  await post(`${path}/address`, { address: '7 Lake Road, Mysuru', pincode: '570001' })
  assert.ok(!(await page(path)).includes('Lake Road') && (await page(`/admin/orders/${id}`)).includes('7 Lake Road'))

  await claim(path)
  assert.equal(said(await offer(id, { price: '5' })), 'offer_late', 'the price stays once money is on its way')
  await money(id, 590)
  assert.match(heard(120).at(-1), /Your order is confirmed[^]*Total: ₹1,180\nPaid: ₹590/)
  await move(id, 'confirmed', 'making')
  assert.equal(said(await ship(id)), 'ship_unpaid')
  await post(`/admin/orders/${id}/rest`, {})
  assert.match(heard(120).at(-1), /It is ready![^]*Amount: ₹590/)
  await claim(path)
  assert.equal(said(await ship(id)), 'check_first')
  await money(id, 590, 590)
  assert.match(heard(120).at(-1), /Everything is paid/)
  assert.equal(said(await ship(id)), 'told')
})

test('a buyer can suggest one price, and Lisha takes it or keeps hers', async () => {
  const start = async () => {
    const path = pathOf(await askIdea())
    const id = await lastOrder()
    await offer(id)
    return { path, id, seen: await seenOn(path) }
  }
  const a = await start()
  for (const price of ['980', '80', 'x']) assert.match((await post(`${a.path}/price`, { seen: a.seen, price })).headers.get('location'), /note=low/)
  await post(`${a.path}/price`, { seen: a.seen, price: '880', why: 'No scarf' })
  assert.ok((await page(a.path)).includes('You suggested ₹880'))
  assert.ok((await page('/admin')).includes('They suggest a price') && (await page(`/admin/orders/${a.id}`)).includes('No scarf'))
  await Promise.all([1, 2].map(() => post(`/admin/orders/${a.id}/price`, { seen: a.seen, answer: 'take' })))
  assert.ok((await page(a.path)).includes('Pay ₹440 by UPI now, and the other ₹440'))

  const b = await start()
  await post(`${b.path}/price`, { seen: b.seen, price: '500' })
  await post(`/admin/orders/${b.id}/price`, { seen: b.seen, answer: 'keep' })
  const page2 = await page(b.path)
  assert.ok(page2.includes('Here is my last price') && page2.includes('₹980') && !page2.includes('Suggest another price'))
  await post(`${b.path}/price`, { seen: await seenOn(b.path), price: '600' })
  assert.ok((await page(b.path)).includes('Here is my last price'))
  await post(`${b.path}/yes`, { seen: await seenOn(b.path) })
  assert.ok((await page(b.path)).includes('Pay ₹490 by UPI now'))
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
  assert.match((await askIdea({}, ['<svg onload=x>'])).headers.get('location'), /note=text/)
  storageWorks = false
  const res = await askIdea({}, [WEBP])
  storageWorks = true
  assert.match(res.headers.get('location'), /note=text/)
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
  assert.equal(said(await post(`${path}/yes`, { seen: await seenOn(path) })), 'untold')
  assert.ok((await page('/admin')).includes('Waiting for payment'))
})

// ---------- Accounts ----------

/** Signs in with the fake Google and returns the cookie. */
const signIn = async (who, spoil = {}) => {
  const go = await fetch(`${SITE}/me/google?to=/custom`, { redirect: 'manual' })
  const q = new URL(go.headers.get('location')).searchParams
  assert.equal(q.get('redirect_uri'), `${SITE}/me/google/back`)
  google = { sub: who, email: `${who}@example.com`, given_name: who, nonce: q.get('nonce'), ...spoil }
  const back = await fetch(`${SITE}/me/google/back?code=${spoil.code ?? 'good'}&state=${spoil.state ?? q.get('state')}`, { redirect: 'manual', headers: { cookie: go.headers.get('set-cookie').split(';')[0] } })
  const mine = back.headers.getSetCookie().find((x) => x.startsWith('__Host-lisha_me='))
  assert.equal(back.headers.get('location'), mine ? '/custom' : '/me?note=google')
  return mine?.split(';')[0]
}

test('Google signs a buyer in, and a sign-in that does not match is refused', async () => {
  const me = await signIn('meera')
  assert.ok((await page('/me', me)).includes('Hello, meera'))
  for (const spoil of [{ state: 'other' }, { nonce: 'other' }, { aud: 'another-app' }, { iss: 'https://example.com' }, { exp: 1 }, { email_verified: false }, { code: 'bad' }]) assert.equal(await signIn('meera', spoil), undefined, JSON.stringify(spoil))
  assert.ok(!(await page('/me', me.replace(/.$/, 'x'))).includes('Hello, meera'))
  assert.ok((await page('/me', '')).includes('Continue with Google'))
  const away = await fetch(`${SITE}/me/google?to=//example.com`, { redirect: 'manual' })
  assert.ok(away.headers.get('set-cookie').includes(encodeURIComponent('/me')) && !away.headers.get('set-cookie').includes('example.com'))
  // A buyer is not the admin.
  assert.equal((await fetch(`${SITE}/admin`, { redirect: 'manual', headers: { cookie: me } })).status, 302)
})

test('an account keeps saved pieces and orders, and never takes the orders of someone else', async () => {
  const p = await addPiece('Heart this', { kind: 'made' })
  const guest = pathOf(await buy([{ id: p.id, qty: 1 }]))
  const here = { wishes: [p.id, 'x'], orders: [guest.slice(3), 'nonsense'] }
  const json = (path, data, as) => post(path, new Blob([JSON.stringify(data)]), { cookie: as })
  const shown = await (await json('/me/here', here, '')).text()
  assert.ok(shown.includes('Orders from this phone') && shown.includes('Heart this') && shown.includes(guest))

  const [ana, bea] = [await signIn('ana'), await signIn('bea')]
  assert.equal((await json('/me/bring', here, ana)).status, 204)
  assert.equal((await json('/me/bring', { orders: here.orders }, bea)).status, 204)
  assert.ok((await page('/me', ana)).includes(guest) && !(await page('/me', bea)).includes(guest))
  assert.ok((await page('/', ana)).includes(`data-me="[${p.id}]"`))
  await post(`/me/wish/${p.id}/off`, {}, { cookie: ana })
  assert.ok((await page('/', ana)).includes('data-me="[]"'))
  assert.equal((await json('/me/bring', here, '')).headers.get('location'), '/me')

  // Ordering while signed in lands in the account, and the address is filled in next time.
  const own = pathOf(await post('/order', { name: 'Ana', phone: String(++phones), address: '5 Hill View, Pune', pincode: '411001', items: JSON.stringify([{ id: p.id, qty: 1 }]) }, { cookie: ana }))
  assert.ok((await page('/me', ana)).includes(own))
  assert.ok((await page('/bag', ana)).includes('5 Hill View') && !(await page('/bag', '')).includes('5 Hill View'))

  // One button on Telegram covers all their orders.
  await connect()
  const link = (await page('/me', ana)).match(/start=(me_\w+)/)[1]
  await write(300, `/start ${link}`)
  await write(301, `/start ${link}`)
  assert.match(heard(300)[0], /^Connected/)
  assert.match(heard(301)[0], /already used/)
  await money(await lastOrder(), 580)
  assert.match(heard(300).at(-1), /Your order is confirmed/)
  await post('/me/quiet', {}, { cookie: ana })
  assert.ok((await page('/me', ana)).includes('start=me_'))
})

test('a custom idea waits as a draft with its photos until it is sent', async () => {
  const [ana, bea] = [await signIn('ana'), await signIn('bea')]
  const before = photos.size
  const save = (more, shots, as = ana) => askIdea(more, shots, { cookie: as }, '/custom/draft')
  assert.equal((await save({}, [], '')).headers.get('location'), '/me')
  assert.match((await save({ idea: 'Half an idea', name: '', phone: '' }, [WEBP, WEBP])).headers.get('location'), /note=draft$/)
  assert.equal(photos.size, before + 4)
  const [, id] = (await page('/me', ana)).match(/\/custom\?draft=(\d+)/)
  const form = await page(`/custom?draft=${id}`, ana)
  assert.ok(form.includes('Half an idea'))
  const [first, second] = JSON.parse(form.match(/data-kept="([^"]+)"/)[1].replaceAll('&quot;', '"'))
  assert.ok(!(await page(`/custom?draft=${id}`, bea)).includes('Half an idea'))
  // Someone else can neither change nor delete it.
  await post(`/me/drafts/${id}/delete`, {}, { cookie: bea })
  await askIdea({ draft: id, kept: second }, [], { cookie: bea })
  assert.ok((await page('/me', ana)).includes('Half an idea'))
  assert.equal(photos.size, before + 4)

  // Taking one photo out deletes it, and sending moves the other one into the request.
  await save({ draft: id, kept: first, idea: 'A whole idea' }, [])
  assert.equal(photos.size, before + 2)
  const sent = pathOf(await askIdea({ draft: id, kept: first, idea: 'A whole idea' }, [], { cookie: ana }))
  const mine = await page('/me', ana)
  assert.ok(mine.includes(sent) && !mine.includes('/custom?draft='))
  assert.ok((await page(sent)).includes(first.replace('.webp', '')))
  assert.equal(photos.size, before + 2)
})

test('deleting an account removes its drafts but keeps its orders', async () => {
  const cara = await signIn('cara')
  const before = photos.size
  const order = pathOf(await askIdea({}, [], { cookie: cara }))
  await askIdea({ idea: 'Not yet' }, [WEBP], { cookie: cara }, '/custom/draft')
  assert.equal(photos.size, before + 2)
  assert.equal((await post('/me/delete', {}, { cookie: cara })).headers.get('location'), '/me?note=gone')
  assert.equal(photos.size, before)
  assert.ok((await page('/me', cara)).includes('Continue with Google'), 'the old cookie opens nothing')
  assert.equal((await fetch(SITE + order)).status, 200)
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

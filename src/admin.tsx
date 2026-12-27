import { Hono } from 'hono'
import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { pairingWord, requireAdmin, signIn, signOut } from './auth'
import { CRAFTS, DEFAULTS, cleanHandle, code, day, fields, moment, money, plural, saveSettings, slugify, small, tgLink, today } from './lib'
import type { App, Bindings, Craft, Ctx, Customer, Order, OrderEvent, Product, Settings, Status } from './lib'
import { SOLD, STAGES, TALKING_HOURS, findChat, getOrder, holdState, holdUntil, moves, replies, setStatus, stageIndex, statusName } from './orders'
import { removePhotos, savePhotos } from './photos'

export const admin = new Hono<App>()

const Page = ({ c, title, at, back, children }: { c: Ctx; title: string; at?: string; back?: string; children: Child }) => {
  const said = c.req.query('said')
  return (
    <>
      {raw('<!DOCTYPE html>')}
      <html lang="en-IN">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <meta name="robots" content="noindex" />
          <title>{title} | Lisha admin</title>
          <link rel="icon" href="/icon.svg" />
          <link rel="apple-touch-icon" href="/icon-180.png" />
          <link rel="stylesheet" href="/admin.css" />
          <script src="/admin.js" type="module"></script>
        </head>
        <body class={at ? '' : 'bare'}>
          {at && (
            <nav class="tabs" aria-label="Admin">
              <a class="mark" href="/" target="_blank"><img src="/icon.svg" alt="Open the shop" width="40" height="40" /></a>
              {[['/admin', 'Today'], ['/admin/orders', 'Orders'], ['/admin/pieces', 'Pieces'], ['/admin/people', 'People'], ['/admin/shop', 'Shop']].map(([href, label]) => (
                <a href={href} aria-current={at === label ? 'page' : undefined}>{label}</a>
              ))}
            </nav>
          )}
          <main>
            {back && <a class="back" href={back}>Back</a>}
            <h1>{title}</h1>
            {said && <p class="said" role="status">{SAID[said] ?? 'Saved.'}</p>}
            {children}
          </main>
        </body>
      </html>
    </>
  )
}

const SAID: Record<string, string> = {
  stock: 'There are not enough of these pieces left to confirm this order. Check the stock first.',
  moved: 'Moved on. The buyer sees it on their order page.',
  moved_already: 'This order had already moved on. Here is where it is now.',
  removed: 'Removed.',
  paired: 'Connected. New orders will reach you on Telegram.',
  unpaired: 'I could not find your word. Send it to the bot, wait a moment, then try again.',
  handle: 'Saved, except your Telegram username. It needs 5 or more letters, numbers or underscores, and no spaces.',
  used: 'This piece is part of an order, so it is hidden from the shop instead of deleted.',
}
const back = (c: Ctx, path: string, said = 'saved') => c.redirect(`${path}?said=${said}`, 303)

const Text = ({ name, label, hint, value, rows, ...rest }: { name: string; label: string; hint?: string; value?: string | number | null; rows?: number; [k: string]: unknown }) => (
  <>
    <label for={name}>{label}</label>
    {rows ? <textarea id={name} name={name} rows={rows} {...rest}>{value}</textarea> : <input id={name} name={name} value={value ?? ''} {...rest} />}
    {hint && <p class="hint">{hint}</p>}
  </>
)
const Tick = ({ label, ...input }: { label: string; name: string; [k: string]: unknown }) => (
  <label class="tick"><input type="checkbox" value="1" {...input} /> <span>{label}</span></label>
)
const Thumb = ({ src }: { src: string }) =>
  src ? <img src={small(src)} alt="" width="52" height="65" loading="lazy" /> : <span class="nopic" />

// ---------- Sign in ----------

const Login = ({ c, to, email, error }: { c: Ctx; to: string; email?: string; error?: string }) => (
  <Page c={c} title="Hello Lisha">
    <form method="post" action="/admin/login" class="stack">
      <input type="hidden" name="to" value={to} />
      <Text name="email" label="Email" type="email" value={email} autocomplete="username" required autofocus />
      <Text name="password" label="Password" type="password" autocomplete="current-password" required />
      {error && <p class="said" role="alert">{error}</p>}
      <button>Sign in</button>
    </form>
  </Page>
)
const localPath = (v = '') => (/^\/admin(\/[\w/-]*)?$/.test(v) ? v : '/admin')

admin.get('/login', (c) => c.html(<Login c={c} to={localPath(c.req.query('to'))} />))
admin.post('/login', async (c) => {
  const f = await fields(c)
  const to = localPath(f('to'))
  const { password } = await c.req.parseBody()
  const problem = await signIn(c, f('email', 200), typeof password === 'string' ? password : '')
  if (!problem) return c.redirect(to, 303)
  const error = {
    wrong: 'That email or password is not right. Check both and try again.',
    slow: 'Too many tries. Wait a minute, then try again.',
    unconfirmed: 'This email is not confirmed in Supabase yet. Confirm the user there, then try again.',
    down: 'Supabase did not accept the request. Check the SUPABASE_KEY secret, and that the project is not paused.',
    setup: 'ADMIN_EMAIL or SUPABASE_KEY is not set yet. See "Put it online" in the README.',
  }[problem]
  return c.html(<Login c={c} to={to} email={f('email', 200)} error={error} />, 401)
})

admin.use(requireAdmin)
admin.post('/logout', (c) => {
  signOut(c)
  return c.redirect('/admin/login', 303)
})

// ---------- Today ----------

type Row = Order & { phone: string; what: string; image: string }
const listOrders = async (db: D1Database, where: string, ...bind: (string | number)[]) =>
  (
    await db
      .prepare(
        `SELECT o.*, k.phone,
           (SELECT group_concat(i.title, ', ') FROM order_items i WHERE i.order_id = o.id) AS what,
           COALESCE((SELECT i.image FROM order_items i WHERE i.order_id = o.id AND i.image != '' LIMIT 1), '') AS image
         FROM orders o JOIN customers k ON k.id = o.customer_id WHERE ${where} LIMIT 200`,
      )
      .bind(...bind)
      .all<Row>()
  ).results

const OrderList = ({ list }: { list: Row[] }) => (
  <ul class="rows">
    {list.map((o) => (
      <li>
        <a href={`/admin/orders/${o.id}`}>
          <Thumb src={o.image} />
          <span>
            <b>{o.name}</b>
            <small>{code(o.id)}, {o.what}</small>
            <small>
              <i class={`tag ${o.status}`}>{statusName(o.status)}</i>
              {o.needed_by && <i class="tag due">Needed {day(o.needed_by)}</i>}
              {o.status === 'new' && !!o.buyer_sent && <i class="tag due">Says they sent it</i>}
            </small>
          </span>
          <span class="end"><b>{money(o.total)}</b><small>{day(o.created_at)}</small></span>
        </a>
      </li>
    ))}
  </ul>
)

admin.get('/', async (c) => {
  const s = c.get('s')
  const db = c.env.DB
  const [open, follow, stats, samples] = await Promise.all([
    listOrders(db, "o.status IN ('new', 'talking', 'confirmed', 'making') ORDER BY o.needed_by = '', o.needed_by, o.id"),
    db.prepare("SELECT * FROM customers WHERE follow_up_on != '' AND follow_up_on <= ? ORDER BY follow_up_on").bind(today()).all<Customer>(),
    db.prepare(
      `SELECT COUNT(*) AS recent, SUM(status NOT IN ('new', 'cancelled')) AS reached,
              (SELECT COALESCE(SUM(total), 0) FROM orders WHERE ${SOLD} AND created_at >= ?) AS month
       FROM (SELECT status FROM orders ORDER BY id DESC LIMIT 30)`,
    ).bind(`${today().slice(0, 7)}-01`).first<{ recent: number; reached: number; month: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM products WHERE sample = 1').first<number>('n'),
  ])
  const todo = [
    !s.telegram && 'Add your Telegram username. Ordering stays closed until you do.',
    !s.about_image && 'Add a photo of yourself or your hands at work. Buyers trust a face.',
    !(s.seller_name && s.seller_contact) && 'Add your name and a contact for questions and complaints.',
    samples! > 0 && `Replace or remove the ${plural(samples!, 'sample piece')} under Pieces.`,
  ].filter(Boolean)
  return c.html(
    <Page c={c} title="Today" at="Today">
      {todo.length > 0 && (
        <section class="setup">
          <h2>Before you open the shop</h2>
          <ul>{todo.map((t) => <li>{t}</li>)}</ul>
          <a class="btn" href="/admin/shop">Open shop settings</a>
        </section>
      )}
      <p class="figures">
        <span><b>{money(stats!.month)}</b> confirmed this month</span>
        {stats!.recent > 0 && <span><b>{stats!.reached} of {stats!.recent}</b> latest orders reached your Telegram</span>}
      </p>
      {follow.results.length > 0 && (
        <section>
          <h2>Write to these people</h2>
          <ul class="rows">
            {follow.results.map((k) => (
              <li><a href={`/admin/people/${k.id}`}><span><b>{k.name}</b><small>{k.follow_up_note || 'Follow up'}</small></span><span class="end"><small>{day(k.follow_up_on)}</small></span></a></li>
            ))}
          </ul>
        </section>
      )}
      {(['talking', 'new', 'confirmed', 'making'] as Status[]).map((status) => {
        const list = open.filter((o) => o.status === status)
        return list.length > 0 && (
          <section>
            <h2>{statusName(status)} <small>{list.length}</small></h2>
            {status === 'new' && <p class="hint">Saved on the website, but not matched to a Telegram message yet. If none arrives, call them.</p>}
            <OrderList list={list} />
          </section>
        )
      })}
      {!open.length && <p class="empty">Nothing is waiting for you. New orders show up here.</p>}
    </Page>,
  )
})

// ---------- Orders ----------

admin.get('/orders', async (c) => {
  const status = c.req.query('status') ?? ''
  const q = (c.req.query('q') ?? '').trim()
  const list = q
    ? await listOrders(c.env.DB, "(o.name LIKE ?1 OR k.phone LIKE ?1 OR 'LC-' || o.id LIKE ?1) ORDER BY o.id DESC", `%${q}%`)
    : status
      ? await listOrders(c.env.DB, 'o.status = ? ORDER BY o.id DESC', status)
      : await listOrders(c.env.DB, '1 ORDER BY o.id DESC')
  return c.html(
    <Page c={c} title="Orders" at="Orders">
      <form class="search"><input type="search" name="q" value={q} placeholder="Name, phone or order number" aria-label="Search orders" /><button>Search</button></form>
      <nav class="chips" aria-label="Filter orders">
        {[['', 'All'], ...STAGES.map((x) => [x.status, x.admin]), ['cancelled', 'Cancelled']].map(([v, label]) => (
          <a href={v ? `/admin/orders?status=${v}` : '/admin/orders'} aria-current={!q && v === status ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {list.length ? <OrderList list={list} /> : <p class="empty">No orders here.</p>}
    </Page>,
  )
})

const orderFor = async (c: Ctx) => getOrder(c.env.DB, 'id', c.req.param('id')!)

admin.get('/orders/:id', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o, items } = full
  const [k, events] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(o.customer_id).first<Customer>(),
    c.env.DB.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id DESC').bind(o.id).all<OrderEvent>(),
  ])
  const [next, cancel] = moves(o.status)
  const hold = holdState(full)
  const path = `/admin/orders/${o.id}`
  return c.html(
    <Page c={c} title={`${code(o.id)}, ${o.name}`} at="Orders" back="/admin/orders">
      <p><i class={`tag ${o.status}`}>{statusName(o.status)}</i> {o.needed_by && <i class="tag due">Needed by {day(o.needed_by)}</i>}</p>
      {hold !== 'none' && <p class="hint">{hold === 'live' ? `Held until ${moment(o.hold_until)}` : 'The hold has ended, so others can buy these pieces'}</p>}
      <div class="actions">
        <a class="btn" href={tgLink(k!.telegram || k!.phone)} target="_blank" rel="noopener">Open Telegram</a>
        <a class="btn" href={`tel:${k!.phone}`}>Call {k!.phone}</a>
        <a class="btn" href={`/admin/people/${k!.id}`}>About {o.name.split(' ')[0]}</a>
      </div>

      <section>
        <ul class="rows">
          {items.map((i) => (
            <li><div>
              <Thumb src={i.image} />
              <span><b>{i.title}</b><small>{[i.choice, i.qty > 1 && `${i.qty} of these`].filter(Boolean).join(', ')}</small></span>
              <span class="end"><b>{money(i.price * i.qty)}</b></span>
            </div></li>
          ))}
        </ul>
        <dl class="facts">
          <div><dt>Delivery to {o.pincode}</dt><dd>{money(o.delivery)}</dd></div>
          <div><dt>Total</dt><dd><b>{money(o.total)}</b></dd></div>
          <div><dt>Still to pay</dt><dd><b>{money(Math.max(0, o.total - o.paid))}</b></dd></div>
          {k!.address && <div><dt>Address</dt><dd class="pre">{k!.address}</dd></div>}
          {!!o.gift && <div><dt>Gift</dt><dd>No price in the parcel</dd></div>}
          {o.gift_note && <div><dt>Card says</dt><dd class="pre">{o.gift_note}</dd></div>}
          {o.message && <div><dt>Their message</dt><dd class="pre">{o.message}</dd></div>}
        </dl>
      </section>

      <section>
        <h2>Replies you can copy</h2>
        {replies(full, new URL(c.req.url).origin).map(([name, text], i) => (
          <details><summary>{name}</summary><p id={`r${i}`}>{text}</p><button type="button" data-copy={`#r${i}`}>Copy</button></details>
        ))}
      </section>

      <section>
        <h2>Payment and delivery</h2>
        <form method="post" action={`${path}/edit`} class="stack">
          <Text name="paid" label="Paid so far" value={o.paid} inputmode="numeric" />
          <Text name="delivery" label="Delivery charge" value={o.delivery} inputmode="numeric" />
          <Text name="tracking" label="Courier and tracking number" value={o.tracking} />
          <button>Save</button>
        </form>
      </section>

      <section>
        <h2>Add an update</h2>
        <form method="post" action={`${path}/note`} class="stack">
          <Text name="text" label="What happened?" rows={2} required maxlength={500} />
          <Photos name="image" max={1} label="Add a photo" value={[]} />
          <Tick name="shared" label="Show this on the buyer's order page" />
          <button>Add update</button>
        </form>
        <ul class="log">
          {events.results.map((e) => (
            <li>{e.image && <img src={small(e.image)} alt="" width="52" />}<span>{e.text}<small>{moment(e.created_at)}{!!e.shared && ', the buyer sees this'}</small></span></li>
          ))}
          <li><span>Order saved on the website<small>{moment(o.created_at)}</small></span></li>
        </ul>
      </section>

      <div class="actions">
        {hold !== 'none' && <form method="post" action={`${path}/hold`}><button class="btn">Hold for {TALKING_HOURS} more hours</button></form>}
        <a class="btn" href={`/o/${o.token}`} target="_blank">See the buyer's page</a>
        {cancel && (
          <form method="post" action={`${path}/status`} data-confirm="Cancel this order? Its pieces go back on sale.">
            <input type="hidden" name="from" value={o.status} /><input type="hidden" name="to" value={cancel} />
            <button class="btn danger">Cancel order</button>
          </form>
        )}
      </div>

      {next && (
        <form class="next" method="post" action={`${path}/status`}>
          <input type="hidden" name="from" value={o.status} />
          <input type="hidden" name="to" value={next} />
          <button>{STAGES[stageIndex(o.status)].next}</button>
        </form>
      )}
    </Page>,
  )
})

admin.post('/orders/:id/status', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const f = await fields(c)
  const path = `/admin/orders/${full.order.id}`
  const to = f('to') as Status
  // A page left open must not move the order twice.
  if (f('from') !== full.order.status) return back(c, path, 'moved_already')
  if (!moves(full.order.status).includes(to)) return c.text('That step is not possible.', 400)
  return back(c, path, await setStatus(c.env.DB, full.order, to))
})
admin.post('/orders/:id/hold', async (c) => {
  await c.env.DB.prepare("UPDATE orders SET hold_until = ? WHERE id = ? AND status IN ('new', 'talking')").bind(holdUntil(TALKING_HOURS), c.req.param('id')).run()
  return back(c, `/admin/orders/${c.req.param('id')}`)
})
const whole = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d.]/g, '')) || 0))
admin.post('/orders/:id/edit', async (c) => {
  const f = await fields(c)
  await c.env.DB.prepare('UPDATE orders SET paid = ?, delivery = ?, tracking = ? WHERE id = ?')
    .bind(whole(f('paid')), whole(f('delivery')), f('tracking'), c.req.param('id')).run()
  return back(c, `/admin/orders/${c.req.param('id')}`)
})
admin.post('/orders/:id/note', async (c) => {
  const f = await fields(c)
  await c.env.DB.prepare('INSERT INTO order_events (order_id, text, image, shared) VALUES (?, ?, ?, ?)')
    .bind(c.req.param('id'), f('text', 500), pictures(f('image', 2000))[0] ?? '', f('shared') === '1' ? 1 : 0).run()
  return back(c, `/admin/orders/${c.req.param('id')}`)
})

// ---------- Photos ----------

/** The browser resizes each photo, uploads it, and keeps the list in a hidden field. */
const Photos = ({ name, label, value, max = 8 }: { name: string; label: string; value: string[]; max?: number }) => (
  <div class="photos" data-photos data-max={max}>
    <input type="hidden" name={name} value={JSON.stringify(value)} />
    <ul />
    <label class="btn">{label}<input type="file" accept="image/*" multiple={max > 1} /></label>
    <p class="hint" role="status" />
  </div>
)
const pictures = (json: string): string[] => {
  try {
    const list: unknown = JSON.parse(json || '[]')
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string' && /^\/(img|samples)\/[\w-]+\.(webp|jpg)$/.test(v)).slice(0, 8) : []
  } catch {
    return []
  }
}
const TYPES: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' }

admin.post('/photos', async (c) => {
  const { large, small: little } = await c.req.parseBody()
  if (!(large instanceof File) || !(little instanceof File) || !TYPES[large.type] || large.type !== little.type) return c.json({ error: 'Only photos can be added.' }, 400)
  if (!c.env.SUPABASE_KEY) return c.json({ error: 'Photo storage is not set up yet. See "Put it online" in the README.' }, 503)
  const src = `/img/${crypto.randomUUID()}.${TYPES[large.type]}`
  if (!(await savePhotos(c.env, { [src.slice(5)]: large, [small(src).slice(5)]: little }))) return c.json({ error: 'The photo storage did not accept the photo. Try again in a minute.' }, 502)
  return c.json({ src })
})

/** Deletes a photo from storage unless an order or another piece still shows it. */
const dropPhoto = async (env: Bindings, src: string) => {
  if (!src.startsWith('/img/')) return
  const used = await env.DB.prepare(
    `SELECT 1 FROM order_items WHERE image = ?1 UNION ALL SELECT 1 FROM order_events WHERE image = ?1
     UNION ALL SELECT 1 FROM product_images WHERE src = ?1 UNION ALL SELECT 1 FROM settings WHERE value = ?1 LIMIT 1`,
  ).bind(src).first()
  if (!used) await removePhotos(env, [src.slice(5), small(src).slice(5)])
}

// ---------- Pieces ----------

const KINDS = { one: 'Only one exists', stock: 'Ready, I have a few', made: 'I make it after the order' }

const SHOW: Record<string, { name: string; where: string }> = {
  '': { name: 'All', where: '1' },
  samples: { name: 'Samples', where: 'sample = 1' },
  ...Object.fromEntries(Object.entries(CRAFTS).map(([craft, { name }]) => [craft, { name, where: `craft = '${craft}'` }])),
  sold: { name: 'Sold', where: "kind != 'made' AND stock = 0" },
  hidden: { name: 'Hidden', where: 'live = 0' },
}

admin.get('/pieces', async (c) => {
  const show = c.req.query('show') ?? ''
  const [{ results }, samples] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM shelf WHERE ${SHOW[show]?.where ?? '1'} ORDER BY id DESC`).all<Product>(),
    c.env.DB.prepare('SELECT 1 FROM products WHERE sample = 1 LIMIT 1').first(),
  ])
  return c.html(
    <Page c={c} title="Pieces" at="Pieces">
      <a class="btn main" href="/admin/pieces/new">Add a piece</a>
      <nav class="chips" aria-label="Filter pieces">
        {Object.entries(SHOW).map(([v, { name }]) => <a href={v ? `/admin/pieces?show=${v}` : '/admin/pieces'} aria-current={v === show ? 'page' : undefined}>{name}</a>)}
      </nav>
      {samples && (
        <div class="samples">
          <p>Pieces marked Sample are examples. Open one and add your own photo to make it real, or remove it here.</p>
          <form method="post" action="/admin/pieces/remove-samples" data-confirm="Remove every sample piece? Your own pieces stay."><button class="btn danger">Remove all samples</button></form>
        </div>
      )}
      <ul class="rows">
        {results.map((p) => (
          <li class={p.sample ? 'split' : undefined}><a href={`/admin/pieces/${p.id}`}>
            <Thumb src={p.image} />
            <span>
              <b>{p.title}</b>
              <small>{p.kind === 'made' ? KINDS.made : p.stock === 0 ? 'Sold' : p.available < p.stock ? `${p.stock} here, ${p.stock - p.available} on hold` : `${p.stock} here`}</small>
              <small>{!p.live && <i class="tag">Hidden</i>}{!!p.featured && <i class="tag confirmed">Favourite</i>}{!!p.sample && <i class="tag due">Sample</i>}</small>
            </span>
            <span class="end"><b>{money(p.price)}</b></span>
          </a>{!!p.sample && (
            <form method="post" action={`/admin/pieces/${p.id}/remove`} data-confirm={`Remove the sample "${p.title}"?`}><button class="btn danger" aria-label={`Remove ${p.title}`}>Remove</button></form>
          )}</li>
        ))}
      </ul>
      {!results.length && <p class="empty">{show ? 'No pieces here.' : 'No pieces yet. Add your first one with a photo, a name and a price.'}</p>}
    </Page>,
  )
})

type Occasion = { id: number; name: string; picked: number }
const loadPiece = async (db: D1Database, id: number) => {
  const [p, images, occasions] = await Promise.all([
    db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<Product>(),
    db.prepare('SELECT src FROM product_images WHERE product_id = ? ORDER BY sort, id').bind(id).all<{ src: string }>(),
    db.prepare('SELECT o.id, o.name, EXISTS (SELECT 1 FROM product_occasions x WHERE x.occasion_id = o.id AND x.product_id = ?) AS picked FROM occasions o ORDER BY o.sort, o.id').bind(id).all<Occasion>(),
  ])
  return { p, images: images.results.map((i) => i.src), occasions: occasions.results }
}

const PieceForm = ({ c, p, images, occasions, error }: { c: Ctx; p: Partial<Product>; images: string[]; occasions: Occasion[]; error?: string }) => (
  <Page c={c} title={p.id ? p.title! : 'Add a piece'} at="Pieces" back="/admin/pieces">
    {error && <p class="said bad" role="alert">{error}</p>}
    {!!p.sample && <p class="samples">This is a sample. Add your own photo and save, and it becomes a real piece: the sample pictures and the Sample mark go away. Change the name, price and story to match yours.</p>}
    <form method="post" action={`/admin/pieces/${p.id ?? 'new'}`} class="stack">
      <Photos name="images" label="Add photos" value={images} />
      <p class="hint">Three photos work best: the whole piece, one in your hand to show the size, and one close up.</p>
      <Text name="title" label="Name" value={p.title} required maxlength={80} />
      <Text name="price" label="Price in rupees" value={p.price} required inputmode="numeric" />
      <fieldset class="picks">
        <legend>What is it?</legend>
        {Object.entries({ crochet: 'Crochet', painting: 'Painting', decor: 'Painted bottle, pot or other thing' }).map(([v, t]) => <Tick type="radio" name="craft" value={v} checked={(p.craft ?? 'crochet') === v} label={t} />)}
      </fieldset>
      <fieldset class="picks">
        <legend>How many are there?</legend>
        {Object.entries(KINDS).map(([v, t]) => <Tick type="radio" name="kind" value={v} checked={(p.kind ?? 'one') === v} label={t} />)}
      </fieldset>
      <div data-for="stock"><Text name="stock" label="How many do you have now?" value={p.stock ?? 1} inputmode="numeric" /></div>
      {p.id && <div data-for="one"><Tick name="sold" checked={p.kind === 'one' && p.stock === 0} label='It is sold. Keep showing it as "Found its home".' /></div>}
      <Text name="days" label="Days until it leaves you" value={p.days ?? 3} inputmode="numeric" />
      <Text name="description" label="Tell its story" value={p.description} rows={4} maxlength={2000} hint="What is it, who is it for, what makes it yours?" />
      <details open={!!(p.size || p.materials || p.care)}>
        <summary>Size, materials and care</summary>
        <Text name="size" label="Size" value={p.size} placeholder="24 cm tall (9.5 in)" />
        <Text name="materials" label="Materials" value={p.materials} placeholder="Cotton yarn, fibre filling" />
        <Text name="hours" label="Hours it took you" value={p.hours} inputmode="decimal" />
        <Text name="care" label="Care" value={p.care} placeholder="Wipe with a damp cloth" />
      </details>
      <details open={!!p.option_values}>
        <summary>Let the buyer choose a colour or type</summary>
        <Text name="option_name" label="What do they choose?" value={p.option_name} placeholder="Colour" />
        <Text name="option_values" label="Choices, with commas between" value={p.option_values} placeholder="Pink, Yellow, White" />
          <p class="hint">Add one photo for each choice, in the same order, and buyers see the photo of what they pick.</p>
      </details>
      <fieldset class="picks">
        <legend>Good for</legend>
        {occasions.map((o) => <Tick name="occasions" value={o.id} checked={!!o.picked} label={o.name} />)}
      </fieldset>
      <Tick name="featured" checked={!!p.featured} label="Favourite. Show it first." />
      <Tick name="live" checked={p.live === undefined || !!p.live} label="Show it in the shop" />
      <div class="next"><button>{p.id ? 'Save changes' : 'Add this piece'}</button></div>
    </form>
    {p.id && (
      <div class="actions">
        <a class="btn" href={`/p/${p.slug}`} target="_blank">See it in the shop</a>
        <form method="post" action={`/admin/pieces/${p.id}/remove`} data-confirm={`Delete ${p.title}? This cannot be undone.`}><button class="btn danger">Delete</button></form>
      </div>
    )}
  </Page>
)

admin.get('/pieces/new', async (c) => {
  const { occasions } = await loadPiece(c.env.DB, 0)
  return c.html(<PieceForm c={c} p={{}} images={[]} occasions={occasions} />)
})
admin.get('/pieces/:id{[0-9]+}', async (c) => {
  const { p, images, occasions } = await loadPiece(c.env.DB, Number(c.req.param('id')))
  return p ? c.html(<PieceForm c={c} p={p} images={images} occasions={occasions} />) : c.notFound()
})

/** Deletes the matching pieces and their photos. A real piece in an order is only hidden; samples always go. Returns true if any were hidden. */
const removePieces = async (env: Bindings, where: 'sample = ?' | 'id = ?', value: number) => {
  const { results: photos } = await env.DB.prepare(`SELECT src FROM product_images WHERE product_id IN (SELECT id FROM products WHERE ${where})`).bind(value).all<{ src: string }>()
  const [, hidden] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM products WHERE ${where} AND (sample = 1 OR NOT EXISTS (SELECT 1 FROM order_items i WHERE i.product_id = products.id))`).bind(value),
    env.DB.prepare(`UPDATE products SET live = 0 WHERE ${where}`).bind(value),
  ])
  for (const { src } of photos) await dropPhoto(env, src)
  return hidden.meta.changes > 0
}
admin.post('/pieces/remove-samples', async (c) => {
  await removePieces(c.env, 'sample = ?', 1)
  return back(c, '/admin/pieces', 'removed')
})
admin.post('/pieces/:id{[0-9]+}/remove', async (c) => back(c, '/admin/pieces', (await removePieces(c.env, 'id = ?', Number(c.req.param('id')))) ? 'used' : 'removed'))

const freeSlug = async (db: D1Database, title: string) => {
  const slug = slugify(title)
  const taken = await db.prepare('SELECT 1 FROM products WHERE slug = ?').bind(slug).first()
  return taken ? `${slug}-${crypto.randomUUID().slice(0, 4)}` : slug
}

admin.post('/pieces/:id{new|[0-9]+}', async (c) => {
  const db = c.env.DB
  const id = Number(c.req.param('id')) || 0
  const [f, body, old] = await Promise.all([fields(c), c.req.parseBody({ all: true }), loadPiece(db, id)])
  if (id && !old.p) return c.notFound()
  const kind = (f('kind') in KINDS ? f('kind') : 'one') as Product['kind']
  const picked = [body.occasions ?? []].flat().map(Number)
  const shown = pictures(f('images', 4000))
  // Her own photos push the sample pictures out. With none of those left, the piece is real.
  const own = shown.filter((src) => src.startsWith('/img/'))
  const images = own.length ? own : shown
  const p = {
    title: f('title', 80), craft: (f('craft') in CRAFTS ? f('craft') : 'crochet') as Craft, price: whole(f('price')), kind,
    stock: kind === 'made' ? 0 : kind === 'one' ? (f('sold') ? 0 : 1) : whole(f('stock')),
    days: whole(f('days')), hours: Number(f('hours')) || null, size: f('size'), materials: f('materials'), care: f('care'),
    description: f('description', 2000), option_name: f('option_name', 40), option_values: f('option_values', 300),
    live: f('live') ? 1 : 0, featured: f('featured') ? 1 : 0,
  }
  if (!p.title || p.price < 1) {
    const occasions = old.occasions.map((o) => ({ ...o, picked: picked.includes(o.id) ? 1 : 0 }))
    const kept = { ...p, id: id || undefined, slug: old.p?.slug, sample: old.p?.sample } as Partial<Product>
    return c.html(<PieceForm c={c} p={kept} images={images} occasions={occasions} error="A piece needs a name and a price." />, 400)
  }

  const cols = Object.keys(p)
  let pieceId = id
  if (old.p) {
    const sample = old.p.sample && images.some((src) => src.startsWith('/samples/')) ? 1 : 0
    // A sample that turns real gets an address that fits its new name. Real pieces keep theirs, so shared links go on working.
    const slug = old.p.sample && !sample && p.title !== old.p.title ? await freeSlug(db, p.title) : old.p.slug
    await db.prepare(`UPDATE products SET slug = ?, sample = ?, ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(slug, sample, ...Object.values(p), id).run()
  } else {
    const row = await db.prepare(`INSERT INTO products (slug, ${cols.join(', ')}) VALUES (?${', ?'.repeat(cols.length)}) RETURNING id`).bind(await freeSlug(db, p.title), ...Object.values(p)).first<{ id: number }>()
    pieceId = row!.id
  }
  await db.batch([
    db.prepare('DELETE FROM product_images WHERE product_id = ?').bind(pieceId),
    ...images.map((src, i) => db.prepare('INSERT INTO product_images (product_id, src, sort) VALUES (?, ?, ?)').bind(pieceId, src, i)),
    db.prepare('DELETE FROM product_occasions WHERE product_id = ?').bind(pieceId),
    db.prepare('INSERT INTO product_occasions (product_id, occasion_id) SELECT ?, id FROM occasions WHERE id IN (SELECT value FROM json_each(?))').bind(pieceId, JSON.stringify(picked)),
  ])
  for (const src of old.images) if (!images.includes(src)) await dropPhoto(c.env, src)
  return back(c, id ? `/admin/pieces/${id}` : '/admin/pieces')
})

// ---------- People ----------

admin.get('/people', async (c) => {
  const q = (c.req.query('q') ?? '').trim()
  const { results } = await c.env.DB.prepare(
    `SELECT k.*, COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.${SOLD} THEN o.total END), 0) AS spent
     FROM customers k LEFT JOIN orders o ON o.customer_id = k.id
     WHERE k.name LIKE ?1 OR k.phone LIKE ?1 OR k.telegram LIKE ?1 OR k.notes LIKE ?1
     GROUP BY k.id ORDER BY MAX(COALESCE(o.id, 0)) DESC LIMIT 200`,
  ).bind(`%${q}%`).all<Customer & { orders: number; spent: number }>()
  return c.html(
    <Page c={c} title="People" at="People">
      <form class="search"><input type="search" name="q" value={q} placeholder="Name, phone or note" aria-label="Search people" /><button>Search</button></form>
      <ul class="rows">
        {results.map((k) => (
          <li><a href={`/admin/people/${k.id}`}>
            <span><b>{k.name}</b><small>{k.phone}{k.telegram && `, @${k.telegram}`}</small>{k.notes && <small>{k.notes.slice(0, 70)}</small>}</span>
            <span class="end"><b>{money(k.spent)}</b><small>{plural(k.orders, 'order')}</small></span>
          </a></li>
        ))}
      </ul>
      {!results.length && <p class="empty">{q ? 'Nobody matches that.' : 'People appear here with their first order.'}</p>}
    </Page>,
  )
})

admin.get('/people/:id', async (c) => {
  const k = await c.env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(c.req.param('id')).first<Customer>()
  if (!k) return c.notFound()
  const orders = await listOrders(c.env.DB, 'o.customer_id = ? ORDER BY o.id DESC', k.id)
  return c.html(
    <Page c={c} title={k.name} at="People" back="/admin/people">
      <div class="actions">
        <a class="btn" href={tgLink(k.telegram || k.phone)} target="_blank" rel="noopener">Open Telegram</a>
        <a class="btn" href={`tel:${k.phone}`}>Call {k.phone}</a>
      </div>
      <form method="post" class="stack">
        <Text name="name" label="Name" value={k.name} required maxlength={80} />
        <Text name="telegram" label="Telegram username" value={k.telegram} hint="Add it once they write to you, so the button above opens the right chat." />
        <Text name="address" label="Delivery address" value={k.address} rows={3} maxlength={500} />
        <Text name="notes" label="Notes only you can see" value={k.notes} rows={3} maxlength={2000} hint="Favourite colours, family birthdays, what they asked for." />
        <Text name="follow_up_on" label="Remind me on" value={k.follow_up_on} type="date" hint="They show up under Today on this date." />
        <Text name="follow_up_note" label="Remind me about" value={k.follow_up_note} placeholder="Her sister's birthday" />
        <div class="next"><button>Save</button></div>
      </form>
      <section><h2>Orders</h2><OrderList list={orders} /></section>
    </Page>,
  )
})
admin.post('/people/:id', async (c) => {
  const f = await fields(c)
  await c.env.DB.prepare('UPDATE customers SET name = ?, telegram = ?, address = ?, notes = ?, follow_up_on = ?, follow_up_note = ? WHERE id = ?')
    .bind(f('name', 80) || 'No name', cleanHandle(f('telegram')), f('address', 500), f('notes', 2000), f('follow_up_on', 10), f('follow_up_note'), c.req.param('id')).run()
  return back(c, `/admin/people/${c.req.param('id')}`)
})

// ---------- Shop settings ----------

admin.get('/shop', async (c) => {
  const s = c.get('s')
  const { results: occasions } = await c.env.DB.prepare('SELECT name FROM occasions ORDER BY sort, id').all<{ name: string }>()
  const word = await pairingWord(c.env)
  return c.html(
    <Page c={c} title="Shop" at="Shop">
      <form method="post" class="stack">
        <h2>Ordering</h2>
        <Text name="telegram" label="Your Telegram username" value={s.telegram} placeholder="lisha_crocher" hint="Every order opens a chat with this account. Without it, nobody can order." />
        <Tick name="away" checked={!!s.away} label="I am away. Pause new orders." />
        <Text name="away_text" label="What to say while you are away" value={s.away_text} rows={2} />
        <Text name="extra_days" label="Extra days for made-to-order pieces" value={s.extra_days} inputmode="numeric" hint="Raise this when your queue is long. Buyers see it on every piece you make after the order." />
        <Text name="hold_hours" label="Hours to hold pieces for a new order" value={s.hold_hours} inputmode="numeric" hint={`Long enough for you to sleep. It becomes ${TALKING_HOURS} hours once their message arrives.`} />

        <h2>Prices and promises</h2>
        <Text name="delivery" label="Delivery charge in rupees" value={s.delivery} inputmode="numeric" />
        <Text name="free_above" label="Free delivery from this amount" value={s.free_above} inputmode="numeric" hint="Type 0 to always charge delivery." />
        <Text name="reply_text" label="How soon you reply" value={s.reply_text} hint="Only promise what you can keep on a busy day." />
        <Text name="pay_text" label="How payment works" value={s.pay_text} rows={3} />
        <Text name="returns_text" label="If something goes wrong" value={s.returns_text} rows={3} />

        <h2>Home page</h2>
        <Text name="headline" label="Headline" value={s.headline} maxlength={80} />
        <Text name="intro" label="Line under the headline" value={s.intro} rows={2} maxlength={200} />
        <Photos name="hero" max={1} label="Change the top picture" value={s.hero ? [s.hero] : []} />
        <p class="hint">Leave it empty to use the crocheted flowers.</p>

        <h2>About you</h2>
        <Photos name="about_image" max={1} label="Add your photo" value={s.about_image ? [s.about_image] : []} />
        <Text name="about" label="Your story" value={s.about} rows={5} maxlength={2000} />
        <Text name="city" label="Your city" value={s.city} />

        <h2>At the bottom of every page</h2>
        <Text name="seller_name" label="Your name or business name" value={s.seller_name} />
        <Text name="seller_address" label="Address" value={s.seller_address} />
        <Text name="seller_contact" label="Phone or email for questions and complaints" value={s.seller_contact} />

        <h2>Occasions</h2>
        <Text name="occasions" label="One on each line" value={occasions.map((o) => o.name).join('\n')} rows={6} hint="An occasion shows in the shop once three pieces have it." />
        <div class="next"><button>Save changes</button></div>
      </form>

      <section>
        <h2>Order alerts on Telegram</h2>
        {!c.env.TELEGRAM_BOT_TOKEN ? (
          <p class="hint">Optional. Add a bot token as described in the README, and a message reaches you for every new order, even when the buyer forgets to press Send.</p>
        ) : s.bot_chat ? (
          <p class="hint">Connected. You get a message for every new order.</p>
        ) : (
          <form method="post" action="/admin/shop/pair" class="stack"><p>Send this word to your bot on Telegram, then press Connect: <b>{word}</b></p><button>Connect</button></form>
        )}
      </section>
      <form method="post" action="/admin/logout"><button class="btn">Sign out</button></form>
    </Page>,
  )
})

const PLAIN = ['headline', 'intro', 'about', 'city', 'reply_text', 'pay_text', 'returns_text', 'away_text', 'seller_name', 'seller_address', 'seller_contact'] as const
const NUMBERS = ['delivery', 'free_above', 'extra_days', 'hold_hours'] as const

admin.post('/shop', async (c) => {
  const f = await fields(c)
  const s = c.get('s')
  const handle = cleanHandle(f('telegram'))
  // A typing mistake must not quietly close the shop, so keep the old username.
  const badHandle = !!f('telegram') && !handle
  const next: Partial<Settings> = { telegram: badHandle ? s.telegram : handle, away: f('away') ? '1' : '' }
  for (const k of PLAIN) next[k] = f(k, 2000)
  for (const k of NUMBERS) next[k] = whole(f(k))
  if (!next.hold_hours) next.hold_hours = DEFAULTS.hold_hours
  if (!next.headline) next.headline = DEFAULTS.headline
  for (const k of ['hero', 'about_image'] as const) next[k] = pictures(f(k, 2000))[0] ?? ''
  await saveSettings(c.env.DB, next)
  for (const k of ['hero', 'about_image'] as const) if (s[k] && s[k] !== next[k]) await dropPhoto(c.env, s[k])

  const names = [...new Map(f('occasions', 1000).split('\n').map((n) => n.trim().slice(0, 30)).filter(Boolean).map((n) => [slugify(n), n]))]
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM occasions WHERE slug NOT IN (SELECT value FROM json_each(?))').bind(JSON.stringify(names.map(([slug]) => slug))),
    ...names.map(([slug, name], i) =>
      c.env.DB.prepare('INSERT INTO occasions (slug, name, sort) VALUES (?, ?, ?) ON CONFLICT (slug) DO UPDATE SET name = excluded.name, sort = excluded.sort').bind(slug, name, i),
    ),
  ])
  return back(c, '/admin/shop', badHandle ? 'handle' : 'saved')
})

admin.post('/shop/pair', async (c) => {
  const chat = c.env.TELEGRAM_BOT_TOKEN ? await findChat(c.env, await pairingWord(c.env)) : null
  if (chat) await saveSettings(c.env.DB, { bot_chat: chat })
  return back(c, '/admin/shop', chat ? 'paired' : 'unpaired')
})

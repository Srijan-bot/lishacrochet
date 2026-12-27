import { Hono } from 'hono'
import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { googleReady, googleReturn, pairingWord, requireAdmin, signIn, signOut } from './auth'
import { connectBot, startLink, tell, tellUpdate } from './bot'
import { CRAFTS, DEFAULTS, cleanEmail, cleanHandle, cleanPhone, cleanProfile, cleanUpi, day, fields, isDate, isOpen, moment, money, plural, saveSettings, slugify, small, tgLink, today } from './lib'
import type { App, Bindings, Craft, Ctx, Custom, Customer, Order, OrderEvent, Product, Settings, Status } from './lib'
import { PAYING, SOLD, STAGES, STEPS, UNTIL_CHECKED, addEvent, dueNow, getOrder, holdState, holdUntil, listOrders, moves, open as notConfirmed, owed, rowStep, setStatus, stageIndex, stepOf } from './orders'
import type { FullOrder, Row, Step } from './orders'
import { missPayment, receivePayment, refundPayment } from './pay'
import { isPhoto, removePhotos, savePhoto, sizes } from './photos'
import { MAKES, answerPrice, craftFor, forgetPictures, makeOffer, offerEnds, saveIdea, sayYes, wishes } from './requests'
import { message } from './words'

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
  told: 'Done. The buyer got a message on Telegram.',
  untold: 'Done. Telegram could not reach this buyer, so please send them the message below.',
  stock: 'The money is noted, but there are not enough of these pieces left. Correct the stock and press Confirm, or cancel the order and send the money back.',
  amount: 'Type the amount you see in your bank, in rupees.',
  ship: 'Not saved. It needs the courier and the tracking number. A link must start with https://',
  ship_unpaid: 'This order is not fully paid, so it is not marked as sent. Tick the box if you want to send it anyway.',
  moved_already: 'This order had already moved on. Here is where it is now.',
  removed: 'Removed.',
  offer: 'The price was not saved. It needs a name, a price and a date from today onwards.',
  check_first: 'First say whether their payment arrived. Then you can do this.',
  offer_late: 'This order is already confirmed or closed, so its price stays as it is.',
  added: 'Added. Now give it a price.',
  bot: 'The bot is connected. Now open it below and press START, so alerts reach you.',
  no_bot: 'Telegram did not accept the bot. Check the TELEGRAM_BOT_TOKEN secret and try again. This only works on the live shop.',
  handle: 'Saved, except your Telegram username. It needs 5 or more letters, numbers or underscores, and no spaces.',
  upi: 'Saved, except your UPI ID. It looks like name@bank, with no spaces.',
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

/** The colour of a step's tag: yellow waits for them, pink waits for Lisha. */
const TONES: Partial<Record<Step, string>> = { price: 'talking', counter: 'talking', check: 'talking', stuck: 'talking', yes: 'new', pay: 'new', short: 'new', rest: 'new' }
const StepTag = ({ step }: { step: Step }) => <i class={`tag ${TONES[step] ?? step}`}>{STEPS[step]}</i>

const OrderList = ({ list }: { list: Row[] }) => (
  <ul class="rows">
    {list.map((o) => (
      <li>
        <a href={`/admin/orders/${o.id}`}>
          <Thumb src={o.image} />
          <span>
            <b>{o.name}</b>
            <small>{o.code}, {o.what}</small>
            <small>
              {o.custom && <i class="tag custom">Custom</i>}
              <StepTag step={rowStep(o)} />
              {o.needed_by && <i class="tag due">Needed {day(o.needed_by)}</i>}
              {o.untold && <i class="tag due">Not told yet</i>}
              {owed(o) > 0 && <i class="tag due">Send back {money(owed(o))}</i>}
            </small>
          </span>
          <span class="end"><b>{o.custom && !o.quoted_at ? 'No price' : money(o.total)}</b><small>{day(o.created_at)}</small></span>
        </a>
      </li>
    ))}
  </ul>
)

admin.get('/', async (c) => {
  const s = c.get('s')
  const db = c.env.DB
  const [open, follow, stats, samples] = await Promise.all([
    listOrders(db, "(o.status IN ('new', 'talking', 'confirmed', 'making') OR o.untold != '' OR (o.status = 'cancelled' AND o.paid > o.refunded) OR EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.status = 'claimed')) ORDER BY o.needed_by = '', o.needed_by, o.id"),
    db.prepare("SELECT * FROM customers WHERE follow_up_on != '' AND follow_up_on <= ? ORDER BY follow_up_on").bind(today()).all<Customer>(),
    db.prepare(
      `SELECT COUNT(*) AS recent, SUM(paid > 0) AS reached,
              (SELECT COALESCE(SUM(total), 0) FROM orders WHERE ${SOLD} AND created_at >= ?) AS month
       FROM (SELECT paid FROM orders WHERE id NOT IN (SELECT order_id FROM requests) ORDER BY id DESC LIMIT 30)`,
    ).bind(`${today().slice(0, 7)}-01`).first<{ recent: number; reached: number; month: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM products WHERE sample = 1').first<number>('n'),
  ])
  const todo = [
    !s.upi_id && 'Add your UPI ID. Ordering stays closed until you do.',
    !s.bot_name && 'Connect your Telegram bot, so buyers get their order news there.',
    s.bot_name && !s.bot_chat && 'Open your bot from the shop settings and press START, so new orders reach you.',
    !s.about_image && 'Add a photo of yourself or your hands at work. Buyers trust a face.',
    !(s.seller_name && s.seller_contact) && 'Add your name and a contact for questions and complaints.',
    !s.custom_off && !s.custom_crochet && !s.custom_painting && !s.custom_decor && 'Say what a custom piece starts from, so people know before they ask.',
    samples! > 0 && `Replace or remove the ${plural(samples!, 'sample piece')} under Pieces.`,
  ].filter(Boolean)
  const at = (step: Step, hint = '') => ({ name: STEPS[step], hint, list: open.filter((o) => rowStep(o) === step) })
  const groups = [
    at('check', 'Look for the money in your bank app, then open the order.'),
    at('price'),
    at('counter'),
    at('stuck', 'Correct the stock and confirm the order, or cancel it and send the money back.'),
    { name: 'Send money back', hint: '', list: open.filter((o) => owed(o) > 0) },
    { name: 'Tell these buyers', hint: 'Telegram did not reach them. Open the order and send the message yourself.', list: open.filter((o) => o.untold) },
    at('short'),
    at('confirmed'),
    at('making'),
    at('rest'),
    at('pay', 'Nothing to do. Their pieces go back on sale by themselves when the time to pay ends.'),
    at('yes'),
  ].filter((g) => g.list.length)
  return c.html(
    <Page c={c} title="Today" at="Today">
      {todo.length > 0 && (
        <section class="setup">
          <h2>{isOpen(s) ? 'Make your shop better' : 'Before you open the shop'}</h2>
          <ul>{todo.map((t) => <li>{t}</li>)}</ul>
          <a class="btn" href="/admin/shop">Open shop settings</a>
        </section>
      )}
      <p class="figures">
        <span><b>{money(stats!.month)}</b> confirmed this month</span>
        {stats!.recent > 0 && <span><b>{stats!.reached} of {stats!.recent}</b> latest orders were paid</span>}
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
      {groups.map(({ name, hint, list }) => (
        <section>
          <h2>{name} <small>{list.length}</small></h2>
          {hint && <p class="hint">{hint}</p>}
          <OrderList list={list} />
        </section>
      ))}
      {!open.length && <p class="empty">Nothing is waiting for you. New orders show up here.</p>}
    </Page>,
  )
})
// ---------- Orders ----------

admin.get('/orders', async (c) => {
  const status = c.req.query('status') ?? ''
  const q = (c.req.query('q') ?? '').trim()
  const list = q
    ? await listOrders(c.env.DB, "(o.name LIKE ?1 OR k.phone LIKE ?1 OR o.code LIKE ?1 OR 'LC-' || o.id LIKE ?1) ORDER BY o.id DESC", `%${q}%`)
    : status === 'custom'
      ? await listOrders(c.env.DB, 'r.order_id IS NOT NULL ORDER BY o.id DESC')
    : status === 'open'
      ? await listOrders(c.env.DB, "o.status IN ('new', 'talking') ORDER BY o.id DESC")
    : status
      ? await listOrders(c.env.DB, 'o.status = ? ORDER BY o.id DESC', status)
      : await listOrders(c.env.DB, '1 ORDER BY o.id DESC')
  return c.html(
    <Page c={c} title="Orders" at="Orders">
      <a class="btn main" href="/admin/orders/new">Add a custom order</a>
      <form class="search"><input type="search" name="q" value={q} placeholder="Name, phone or order code" aria-label="Search orders" /><button>Search</button></form>
      <nav class="chips" aria-label="Filter orders">
        {[['', 'All'], ['custom', 'Custom'], ['open', 'Not confirmed'], ...STAGES.map((x) => [x.status, STEPS[x.status as Step]]), ['cancelled', 'Cancelled']].map(([v, label]) => (
          <a href={v ? `/admin/orders?status=${v}` : '/admin/orders'} aria-current={!q && v === status ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {list.length ? <OrderList list={list} /> : <p class="empty">No orders here.</p>}
    </Page>,
  )
})

/** For requests that reach Lisha in person, by phone or on Instagram. The buyer gets the same page and price. */
const NewCustom = ({ c, v = () => '', error }: { c: Ctx; v?: (name: string) => string; error?: string }) => (
  <Page c={c} title="Add a custom order" at="Orders" back="/admin/orders">
    {error && <p class="said bad" role="alert">{error}</p>}
    <p class="hint">For someone who asked you in person, by phone or on Instagram. Next you give a price, and they get a page where they can say yes.</p>
    <form method="post" class="stack">
      <Text name="name" label="Their name" value={v('name')} required maxlength={80} />
      <Text name="phone" label="Their phone number" value={v('phone')} type="tel" required maxlength={20} />
      <fieldset class="picks">
        <legend>What is it?</legend>
        {Object.entries(MAKES).map(([craft, { name }]) => <Tick type="radio" name="craft" value={craft} checked={(v('craft') || 'crochet') === craft} label={name} />)}
      </fieldset>
      <Text name="idea" label="What do they want?" value={v('idea')} rows={4} required maxlength={1500} hint="They see this on their page." />
      <Text name="needed_by" label="When do they need it?" value={v('needed_by')} type="date" />
      <div class="next"><button>Add it</button></div>
    </form>
  </Page>
)
admin.get('/orders/new', (c) => c.html(<NewCustom c={c} />))
admin.post('/orders/new', async (c) => {
  const f = await fields(c)
  const phone = cleanPhone(f('phone', 20))
  const name = f('name', 80)
  const idea = f('idea', 1500)
  if (!phone || !name || !idea) return c.html(<NewCustom c={c} v={(k) => f(k, 1500)} error={phone ? 'A custom order needs a name and what they want.' : 'Please check the phone number. It should have 10 digits.'} />, 400)
  const token = await saveIdea(c.env.DB, { craft: craftFor(f('craft')) || 'other', idea, name, phone, needed_by: realDate(f('needed_by', 10)), size: '', colours: '', budget: '' }, null, null)
  return back(c, `/admin/orders/${(await getOrder(c.env.DB, 'token', token))!.order.id}`, 'added')
})
const realDate = (v: string) => (/^\d{4}-\d\d-\d\d$/.test(v) && isDate(v) ? v : '')

const IdeaPart = ({ o, custom }: { o: Order; custom: Custom }) => (
  <section>
    <h2>Their idea</h2>
    <p class="pre idea">{custom.idea}</p>
    {custom.photos.length > 0 && <ul class="shots">{custom.photos.map((src, n) => <li><a href={src} target="_blank"><img src={small(src)} alt={`Their photo ${n + 1}`} width="110" height="137" /></a></li>)}</ul>}
    <dl class="facts">
      <div><dt>What</dt><dd>{MAKES[custom.craft].name}</dd></div>
      {wishes(o, custom).map(([k, v]) => <div><dt>{k}</dt><dd>{k === 'Like' && custom.like_slug ? <a href={`/p/${custom.like_slug}`} target="_blank">{v}</a> : v}</dd></div>)}
    </dl>
  </section>
)

const Fact = ({ name, children }: { name: string; children: Child }) => <div><dt>{name}</dt><dd>{children}</dd></div>

const OfferPart = ({ o, custom, title, s }: { o: Order; custom: Custom; title: string; s: Settings }) => {
  const path = `/admin/orders/${o.id}`
  const form = (
    <form method="post" action={`${path}/offer`} class="stack">
      <Text name="title" label="What you will make" value={title} required maxlength={80} hint="Say it so they know exactly what they get, like Grey elephant with a pink scarf, 20 cm." />
      <Text name="price" label="Price in rupees" value={o.subtotal || ''} required inputmode="numeric" />
      <Text name="delivery" label="Delivery charge" value={custom.quoted_at ? o.delivery : s.delivery} inputmode="numeric" />
      <Text name="advance" label="First payment, before you start" value={custom.advance || ''} inputmode="numeric" hint="Leave it empty to ask for half." />
      <Text name="ready_by" label="Ready by" value={custom.ready_by} type="date" min={today()} required hint={o.needed_by ? `They need it by ${day(o.needed_by)}. Leave time for delivery.` : undefined} />
      <Text name="includes" label="Good to know" value={custom.quoted_at ? custom.includes : s.custom_terms} rows={5} maxlength={1000} />
      <Tick name="final" checked={custom.counter > 0 || !!custom.final} label="This is my last price. They cannot suggest another one." />
      <button class="main">{custom.quoted_at ? 'Save the new price' : 'Give this price'}</button>
    </form>
  )
  if (!custom.quoted_at) return <section><h2>Your price</h2>{form}</section>
  return (
    <section>
      {custom.counter > 0 && (
        <div class="samples">
          <h2>They suggest {money(custom.counter)}</h2>
          {custom.counter_note && <p class="pre">{custom.counter_note}</p>}
          <p class="hint">Your price is {money(o.total)}. Both include delivery.</p>
          <div class="actions">
            {[['take', `Agree to ${money(custom.counter)}`], ['keep', `Keep ${money(o.total)} as my last price`]].map(([answer, label]) => (
              <form method="post" action={`${path}/price`}><input type="hidden" name="seen" value={custom.quoted_at} /><input type="hidden" name="answer" value={answer} /><button class={answer === 'take' ? 'main' : ''}>{label}</button></form>
            ))}
          </div>
        </div>
      )}
      <h2>Your price</h2>
      <dl class="facts">
        <Fact name={title}>{money(o.subtotal)}</Fact>
        <Fact name="Delivery">{money(o.delivery)}</Fact>
        <Fact name="Total"><b>{money(o.total)}</b></Fact>
        <Fact name="First payment"><b>{money(custom.advance)}</b></Fact>
        <Fact name="Ready by">{day(custom.ready_by)}</Fact>
        {!custom.agreed_at && <Fact name="Good until">{day(offerEnds(custom))}</Fact>}
      </dl>
      {!custom.agreed_at && (
        <form method="post" action={`${path}/yes`}><input type="hidden" name="seen" value={custom.quoted_at} /><button class="btn">They said yes to me directly</button></form>
      )}
      <details><summary>Change the price</summary>{custom.agreed_at && <p class="hint">They said yes to this price. If you change it, they have to say yes again.</p>}{form}</details>
    </section>
  )
}

/** Money coming in. The buyer's reference number is only a claim, so Lisha types what she sees in her bank. */
const MoneyPart = ({ full }: { full: FullOrder }) => {
  const { order: o, custom } = full
  const step = stepOf(o, custom)
  const due = dueNow(o, custom)
  const path = `/admin/orders/${o.id}`
  if (step !== 'check' && !PAYING.includes(step)) return null
  const form = (
    <form method="post" action={`${path}/money`} class="stack">
      <input type="hidden" name="seen" value={o.paid} />
      <Text name="amount" label="Amount you see in your bank, in rupees" inputmode="numeric" autocomplete="off" required hint={`They have to pay ${money(due)} now.`} />
      <button class="main">The money is here</button>
    </form>
  )
  if (step !== 'check') return <section><details open={step === 'short'}><summary>Has the money arrived?</summary>{form}</details></section>
  return (
    <section class="setup">
      <h2>Check your bank for {money(due)}</h2>
      <p>They say they paid. Look for this reference number in your bank or UPI app, not in a screenshot.</p>
      <p class="ref" id="ref">{o.claim}</p>
      {form}
      <form method="post" action={`${path}/missing`} data-confirm="Tell the buyer that you cannot find this payment?">
        <input type="hidden" name="ref" value={o.claim ?? ''} /><button class="btn">I cannot find it</button>
      </form>
    </section>
  )
}

const COURIERS = ['India Post', 'Delhivery', 'DTDC', 'Blue Dart', 'Ekart', 'Xpressbees', 'Shadowfax']
const ShipPart = ({ o }: { o: Order }) => {
  if (o.claim || (o.status !== 'confirmed' && o.status !== 'making' && o.status !== 'sent')) return null
  const left = Math.max(0, o.total - o.paid)
  const form = (
    <form method="post" action={`/admin/orders/${o.id}/ship`} class="stack">
      <Text name="courier" label="Courier" value={o.courier} list="couriers" autocomplete="off" required maxlength={40} />
      <datalist id="couriers">{COURIERS.map((x) => <option value={x} />)}</datalist>
      <Text name="tracking" label="Tracking number (AWB)" value={o.tracking} autocomplete="off" required maxlength={40} />
      <Text name="tracking_url" label="Link to follow the parcel (optional)" value={o.tracking_url} type="url" placeholder="https://" maxlength={300} />
      {left > 0 && o.status !== 'sent' && <Tick name="unpaid" label={`Send it although ${money(left)} is not paid`} />}
      <button class="main">{o.status === 'sent' ? 'Save and tell the buyer' : 'It is on its way. Tell the buyer'}</button>
    </form>
  )
  return o.status === 'sent' ? <section><details><summary>Correct the tracking number</summary>{form}</details></section> : <section><h2>Send it</h2>{form}</section>
}

const orderFor = async (c: Ctx) => getOrder(c.env.DB, 'id', c.req.param('id')!)

admin.get('/orders/:id', async (c) => {
  const s = c.get('s')
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o, items, custom } = full
  const step = stepOf(o, custom)
  const early = custom && notConfirmed(o.status)
  const [k, events] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM customers WHERE id = ?').bind(o.customer_id).first<Customer>(),
    c.env.DB.prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id DESC').bind(o.id).all<OrderEvent>(),
  ])
  const [next, cancel] = moves(o.status)
  // Confirming normally happens with the payment. The button is for when the money was there but the pieces were not.
  const button = notConfirmed(o.status) ? (step === 'stuck' ? 'Confirm the order' : '') : STAGES[stageIndex(o.status)]?.next
  const hold = holdState(full)
  const path = `/admin/orders/${o.id}`
  const text = message(full, s, new URL(c.req.url).origin)
  const address = o.address || k!.address
  const back = owed(o)
  return c.html(
    <Page c={c} title={`${o.code}, ${o.name}`} at="Orders" back="/admin/orders">
      <p>{custom && <i class="tag custom">Custom</i>} <StepTag step={step} /> {o.needed_by && <i class="tag due">Needed by {day(o.needed_by)}</i>}</p>
      {hold !== 'none' && <p class="hint">{hold === 'ended' ? 'The hold has ended, so others can buy these pieces' : o.hold_until === UNTIL_CHECKED ? 'Held until you decide' : `Held until ${moment(o.hold_until)}`}</p>}

      <MoneyPart full={full} />
      {back > 0 && (
        <section class="setup">
          <h2>Send {money(back)} back</h2>
          <p>Send it from your UPI app to the account it came from. Then note it here, and the buyer gets a message.</p>
          <form method="post" action={`${path}/refund`} class="stack">
            <input type="hidden" name="seen" value={o.refunded} />
            <Text name="amount" label="Amount you sent back, in rupees" value={back} inputmode="numeric" required />
            <Text name="ref" label="Reference number (optional)" maxlength={40} autocomplete="off" />
            <button class="main">I have sent it back</button>
          </form>
        </section>
      )}

      <section class={o.untold ? 'setup' : ''}>
        <details open={!!o.untold}>
          <summary>{o.untold ? 'Tell the buyer. Telegram did not reach them' : 'The latest message for the buyer'}</summary>
          <p id="news" class="pre">{text}</p>
          <div class="actions">
            <a class="btn" href={`https://wa.me/${k!.phone.slice(1)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">WhatsApp</a>
            <a class="btn" href={`sms:${k!.phone}?&body=${encodeURIComponent(text)}`}>SMS</a>
            <button type="button" data-copy="#news">Copy</button>
            {o.untold && <form method="post" action={`${path}/told`}><button>I told them</button></form>}
          </div>
        </details>
      </section>
      <div class="actions">
        <a class="btn" href={tgLink(k!.telegram || k!.phone)} target="_blank" rel="noopener">Open Telegram</a>
        <a class="btn" href={`tel:${k!.phone}`}>Call {k!.phone}</a>
        <a class="btn" href={`/admin/people/${k!.id}`}>About {o.name.split(' ')[0]}</a>
      </div>

      {custom && <IdeaPart o={o} custom={custom} />}
      {early && !o.paid && !o.claim && <OfferPart o={o} custom={custom} title={items[0].title} s={s} />}

      <section>
        {!early && <ul class="rows">
          {items.map((i) => (
            <li><div>
              <Thumb src={i.image} />
              <span><b>{i.title}</b><small>{[i.choice, i.qty > 1 && `${i.qty} of these`].filter(Boolean).join(', ')}</small></span>
              <span class="end"><b>{money(i.price * i.qty)}</b></span>
            </div></li>
          ))}
        </ul>}
        <dl class="facts">
          {!early && <>
            <Fact name={o.pincode ? `Delivery to ${o.pincode}` : 'Delivery'}>{money(o.delivery)}</Fact>
            <Fact name="Total"><b>{money(o.total)}</b></Fact>
          </>}
          {o.paid > 0 && <Fact name="Paid">{money(o.paid)}</Fact>}
          {o.refunded > 0 && <Fact name="Sent back">{money(o.refunded)}</Fact>}
          {!early && o.status !== 'cancelled' && <Fact name="Still to pay"><b>{money(Math.max(0, o.total - o.paid))}</b></Fact>}
          {!early && custom?.ready_by && <Fact name="Ready by">{day(custom.ready_by)}</Fact>}
          {address ? <div><dt>Address</dt><dd class="pre">{`${address}\n${o.pincode}`}</dd></div> : step !== 'price' && <Fact name="Address">Not given yet</Fact>}
          {o.tracking && <Fact name={o.courier || 'Tracking'}>{o.tracking}</Fact>}
          {!!o.gift && <Fact name="Gift">No price in the parcel</Fact>}
          {o.gift_note && <div><dt>Card says</dt><dd class="pre">{o.gift_note}</dd></div>}
          {o.message && <div><dt>Their message</dt><dd class="pre">{o.message}</dd></div>}
        </dl>
        {custom && !o.rest_at && o.paid < o.total && (o.status === 'confirmed' || o.status === 'making') && (
          <form method="post" action={`${path}/rest`}><button class="btn main">It is ready. Ask for the other {money(o.total - o.paid)}</button></form>
        )}
        <details>
          <summary>Correct a mistake</summary>
          <form method="post" action={`${path}/edit`} class="stack">
            <Text name="paid" label="Paid so far" value={o.paid} inputmode="numeric" hint="This only changes the number. It does not confirm the order or tell the buyer." />
            {!custom && <Text name="delivery" label="Delivery charge" value={o.delivery} inputmode="numeric" />}
            <Text name="address" label="Delivery address" value={o.address} rows={3} maxlength={400} />
            <Text name="pincode" label="PIN code" value={o.pincode} inputmode="numeric" maxlength={6} />
            <button>Save</button>
          </form>
        </details>
      </section>
      <ShipPart o={o} />

      <section>
        <h2>Add an update</h2>
        <form method="post" action={`${path}/note`} class="stack">
          <Text name="text" label="What happened?" rows={2} required maxlength={500} />
          <Photos name="image" max={1} label="Add a photo" value={[]} />
          <Tick name="shared" label="Show this to the buyer" />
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
        {hold !== 'none' && o.hold_until !== UNTIL_CHECKED && <form method="post" action={`${path}/hold`}><button class="btn">Hold for {MORE_HOURS} more hours</button></form>}
        <a class="btn" href={`/o/${o.token}`} target="_blank">See the buyer's page</a>
        {cancel && step !== 'check' && (
          <form method="post" action={`${path}/status`} data-confirm={custom ? `Close this ${early ? 'request' : 'order'}? Their photos are deleted, and this cannot be undone.` : 'Cancel this order? Its pieces go back on sale.'}>
            <input type="hidden" name="from" value={o.status} /><input type="hidden" name="to" value={cancel} />
            <button class="btn danger">{early ? 'I cannot make this. Close it' : 'Cancel order'}</button>
          </form>
        )}
      </div>

      {next && button && (
        <form class="next" method="post" action={`${path}/status`}>
          <input type="hidden" name="from" value={o.status} />
          <input type="hidden" name="to" value={next} />
          <button>{button}</button>
        </form>
      )}
    </Page>,
  )
})

const MORE_HOURS = 48
/** Ends an action: the buyer hears about it, and Lisha sees whether they did. */
const told = async (c: Ctx, id: number) => back(c, `/admin/orders/${id}`, (await tell(c.env, c.get('s'), id, new URL(c.req.url).origin)) ? 'told' : 'untold')
const whole = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d.]/g, '')) || 0))

admin.post('/orders/:id/money', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o, custom } = full
  const f = await fields(c)
  const path = `/admin/orders/${o.id}`
  const amount = whole(f('amount'))
  if (!amount) return back(c, path, 'amount')
  const step = stepOf(o, custom)
  // A page left open must not count the same money twice.
  if (f('seen') !== String(o.paid) || (step !== 'check' && !PAYING.includes(step)) || !(await receivePayment(c.env.DB, o, amount))) return back(c, path, 'moved_already')
  const now = (await orderFor(c))!
  if (stepOf(now.order, now.custom) === 'stuck' && (await setStatus(c.env.DB, now.order, 'confirmed')) === 'stock') return back(c, path, 'stock')
  return told(c, o.id)
})
admin.post('/orders/:id/missing', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o } = full
  if (!o.claim || (await fields(c))('ref') !== o.claim || !(await missPayment(c.env.DB, o, c.get('s').hold_hours))) return back(c, `/admin/orders/${o.id}`, 'moved_already')
  return told(c, o.id)
})
admin.post('/orders/:id/refund', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o } = full
  const f = await fields(c)
  const amount = whole(f('amount'))
  const path = `/admin/orders/${o.id}`
  if (!amount) return back(c, path, 'amount')
  if (!owed(o) || f('seen') !== String(o.refunded) || !(await refundPayment(c.env.DB, o, amount, f('ref', 40)))) return back(c, path, 'moved_already')
  return told(c, o.id)
})
admin.post('/orders/:id/rest', async (c) => {
  const { meta } = await c.env.DB.prepare("UPDATE orders SET rest_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ? AND rest_at = '' AND status IN ('confirmed', 'making') AND paid < total").bind(c.req.param('id')).run()
  return meta.changes ? told(c, Number(c.req.param('id'))) : back(c, `/admin/orders/${c.req.param('id')}`, 'moved_already')
})
admin.post('/orders/:id/ship', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o } = full
  const f = await fields(c)
  const path = `/admin/orders/${o.id}`
  const [courier, tracking, url] = [f('courier', 40), f('tracking', 40), f('tracking_url', 300)]
  if (!courier || !tracking || (url && !/^https:\/\/[^\s"<>]+$/.test(url))) return back(c, path, 'ship')
  if (o.status !== 'confirmed' && o.status !== 'making' && o.status !== 'sent') return back(c, path, 'moved_already')
  if (o.claim) return back(c, path, 'check_first')
  if (o.status !== 'sent' && o.paid < o.total && !f('unpaid')) return back(c, path, 'ship_unpaid')
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE orders SET courier = ?, tracking = ?, tracking_url = ? WHERE id = ?').bind(courier, tracking, url, o.id),
    addEvent(c.env.DB, o.id, `${courier}, tracking number ${tracking}`),
  ])
  if (o.status !== 'sent' && (await setStatus(c.env.DB, o, 'sent')) !== 'moved') return back(c, path, 'moved_already')
  return told(c, o.id)
})
admin.post('/orders/:id/told', async (c) => {
  await c.env.DB.prepare("UPDATE orders SET untold = '' WHERE id = ?").bind(c.req.param('id')).run()
  return back(c, `/admin/orders/${c.req.param('id')}`)
})

admin.post('/orders/:id/status', async (c) => {
  const full = await orderFor(c)
  if (!full) return c.notFound()
  const { order: o, custom } = full
  const f = await fields(c)
  const path = `/admin/orders/${o.id}`
  const to = f('to') as Status
  // A page left open must not move the order twice.
  if (f('from') !== o.status) return back(c, path, 'moved_already')
  const step = stepOf(o, custom)
  if (step === 'check') return back(c, path, 'check_first')
  // Sending needs a tracking number, and confirming needs the money.
  if (to === 'sent' || (to === 'confirmed' && step !== 'stuck') || !moves(o.status).includes(to)) return c.text('That step is not possible.', 400)
  const said = await setStatus(c.env.DB, o, to)
  if (said !== 'moved') return back(c, path, said)
  if (custom && to === 'cancelled') await forgetPictures(c.env, custom)
  return told(c, o.id)
})
admin.post('/orders/:id/offer', async (c) => {
  const full = await orderFor(c)
  if (!full?.custom) return c.notFound()
  const f = await fields(c)
  const path = `/admin/orders/${full.order.id}`
  const title = f('title', 80)
  const [price, delivery] = [whole(f('price')), whole(f('delivery'))]
  const ready_by = realDate(f('ready_by', 10))
  if (!title || price < 1 || ready_by < today()) return back(c, path, 'offer')
  const [moved] = await makeOffer(c.env.DB, full.order.id, {
    title, price, delivery, ready_by, includes: f('includes', 1000), advance: whole(f('advance')) || Math.ceil((price + delivery) / 2), final: !!f('final'),
  })
  return moved.meta.changes ? told(c, full.order.id) : back(c, path, 'offer_late')
})
admin.post('/orders/:id/price', async (c) => {
  const full = await orderFor(c)
  if (!full?.custom) return c.notFound()
  const f = await fields(c)
  const done = f('seen', 40) === full.custom.quoted_at && (await answerPrice(c.env.DB, full.order, full.custom, f('answer') === 'take'))
  return done ? told(c, full.order.id) : back(c, `/admin/orders/${full.order.id}`, 'moved_already')
})
admin.post('/orders/:id/yes', async (c) => {
  const f = await fields(c)
  const id = Number(c.req.param('id'))
  return (await sayYes(c.env.DB, id, f('seen', 40), 'They said yes to you directly')) ? told(c, id) : back(c, `/admin/orders/${id}`, 'moved_already')
})
admin.post('/orders/:id/hold', async (c) => {
  await c.env.DB.prepare("UPDATE orders SET hold_until = ? WHERE id = ? AND status IN ('new', 'talking') AND hold_until < ?").bind(holdUntil(MORE_HOURS), c.req.param('id'), UNTIL_CHECKED).run()
  return back(c, `/admin/orders/${c.req.param('id')}`)
})
admin.post('/orders/:id/edit', async (c) => {
  const f = await fields(c)
  await c.env.DB.prepare('UPDATE orders SET paid = ?, delivery = CASE WHEN id IN (SELECT order_id FROM requests) THEN delivery ELSE ? END, address = ?, pincode = ? WHERE id = ?')
    .bind(whole(f('paid')), whole(f('delivery')), f('address', 400), f('pincode', 6), c.req.param('id')).run()
  return back(c, `/admin/orders/${c.req.param('id')}`)
})
admin.post('/orders/:id/note', async (c) => {
  const f = await fields(c)
  const id = Number(c.req.param('id'))
  const shared = f('shared') === '1'
  await c.env.DB.prepare('INSERT INTO order_events (order_id, text, image, shared) VALUES (?, ?, ?, ?)')
    .bind(id, f('text', 500), pictures(f('image', 2000))[0] ?? '', shared ? 1 : 0).run()
  if (shared) c.executionCtx.waitUntil(tellUpdate(c.env, id, f('text', 500), new URL(c.req.url).origin))
  return back(c, `/admin/orders/${id}`)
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

admin.post('/photos', async (c) => {
  const { large, small: little } = await c.req.parseBody()
  if (!isPhoto(large, little)) return c.json({ error: 'Only photos can be added.' }, 400)
  if (!c.env.SUPABASE_KEY) return c.json({ error: 'Photo storage is not set up yet. See "Put it online" in the README.' }, 503)
  const src = await savePhoto(c.env, large as File, little as File)
  if (!src) return c.json({ error: 'The photo storage did not accept the photo. Try again in a minute.' }, 502)
  return c.json({ src })
})

/** Deletes a photo from storage unless an order or another piece still shows it. */
const dropPhoto = async (env: Bindings, src: string) => {
  if (!src.startsWith('/img/')) return
  const used = await env.DB.prepare(
    `SELECT 1 FROM order_items WHERE image = ?1 UNION ALL SELECT 1 FROM order_events WHERE image = ?1
     UNION ALL SELECT 1 FROM product_images WHERE src = ?1 UNION ALL SELECT 1 FROM settings WHERE value = ?1 LIMIT 1`,
  ).bind(src).first()
  if (!used) await removePhotos(env, sizes(src))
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
    c.env.DB.prepare(`SELECT *, (SELECT COUNT(*) FROM wishes w WHERE w.product_id = shelf.id) AS hearts FROM shelf WHERE ${SHOW[show]?.where ?? '1'} ORDER BY id DESC`).all<Product & { hearts: number }>(),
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
              <small>{!p.live && <i class="tag">Hidden</i>}{!!p.featured && <i class="tag confirmed">Favourite</i>}{!!p.sample && <i class="tag due">Sample</i>}{p.hearts > 0 && <i class="tag">Saved by {p.hearts}</i>}</small>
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
  const live = c.req.url.startsWith('https:') || !!c.env.TELEGRAM_API
  return c.html(
    <Page c={c} title="Shop" at="Shop">
      <form method="post" class="stack">
        <h2>Ordering</h2>
        <Text name="upi_id" label="Your UPI ID" value={s.upi_id} placeholder="name@bank" autocomplete="off" hint="Buyers pay to this. Check every letter, then test it with ₹1. Without it, nobody can order." />
        <Text name="upi_name" label="Name buyers see when they pay you" value={s.upi_name} maxlength={60} hint="Exactly as their payment app shows it, so they know it is you." />
        <Text name="telegram" label="Your own Telegram username (optional)" value={s.telegram} placeholder="lisha_crocher" hint="For questions to you as a person. Orders do not need it." />
        <Tick name="away" checked={!!s.away} label="I am away. Pause new orders." />
        <Text name="away_text" label="What to say while you are away" value={s.away_text} rows={2} />
        <Text name="extra_days" label="Extra days for made-to-order pieces" value={s.extra_days} inputmode="numeric" hint="Raise this when your queue is long. Buyers see it on every piece you make after the order." />
        <Text name="hold_hours" label="Hours to hold pieces for a new order" value={s.hold_hours} inputmode="numeric" hint="The time a buyer has to pay. Once they say they have paid, their pieces stay held until you check." />

        <h2>Prices and promises</h2>
        <Text name="delivery" label="Delivery charge in rupees" value={s.delivery} inputmode="numeric" />
        <Text name="free_above" label="Free delivery from this amount" value={s.free_above} inputmode="numeric" hint="Type 0 to always charge delivery." />
        <Text name="reply_text" label="How soon you reply" value={s.reply_text} hint="Leave it empty to say nothing. Only promise what you can keep on a busy day." />
        <Text name="pay_text" label="How payment works" value={s.pay_text} rows={3} />
        <Text name="returns_text" label="If something goes wrong" value={s.returns_text} rows={3} />

        <h2>Custom orders</h2>
        <p class="hint">People send you an idea and photos. You give a price, and they say yes on their page.</p>
        <Tick name="custom_off" checked={!!s.custom_off} label="Pause custom orders" />
        <Text name="custom_crochet" label="Custom crochet starts from" value={s.custom_crochet || ''} inputmode="numeric" />
        <Text name="custom_painting" label="Custom paintings start from" value={s.custom_painting || ''} inputmode="numeric" />
        <Text name="custom_decor" label="Custom painted decor starts from" value={s.custom_decor || ''} inputmode="numeric" hint="In rupees. Leave these empty to show no price." />
        <Text name="custom_budgets" label="Budgets people can choose, one on each line" value={s.custom_budgets} rows={4} />
        <Text name="custom_terms" label="Good to know, added to every price you give" value={s.custom_terms} rows={5} maxlength={1000} hint="Say here what happens to the first payment if they change their mind." />

        <h2>Home page</h2>
        <Text name="headline" label="Headline" value={s.headline} maxlength={80} />
        <Text name="intro" label="Line under the headline" value={s.intro} rows={2} maxlength={200} />
        <Photos name="hero" max={1} label="Change the top picture" value={s.hero ? [s.hero] : []} />
        <p class="hint">Leave it empty to use the crocheted flowers.</p>

        <h2>About you</h2>
        <Photos name="about_image" max={1} label="Add your photo" value={s.about_image ? [s.about_image] : []} />
        <Text name="about" label="Your story" value={s.about} rows={9} maxlength={2000} />
        <Text name="city" label="Your city" value={s.city} />

        <h2>At the bottom of every page</h2>
        <Text name="instagram" label="Instagram" value={s.instagram} />
        <Text name="threads" label="Threads" value={s.threads} />
        <Text name="youtube" label="YouTube" value={s.youtube} hint="For these three, your @name or the link to your page." />
        <Text name="email" label="Email" value={s.email} type="email" hint="Your bot's Telegram link shows next to these." />
        <Text name="seller_name" label="Your name or business name" value={s.seller_name} />
        <Text name="seller_address" label="Address" value={s.seller_address} />
        <Text name="seller_contact" label="Phone or email for questions and complaints" value={s.seller_contact} />

        <h2>Occasions</h2>
        <Text name="occasions" label="One on each line" value={occasions.map((o) => o.name).join('\n')} rows={6} hint="An occasion shows in the shop once three pieces have it." />
        <div class="next"><button>Save changes</button></div>
      </form>

      <section>
        <h2>Telegram bot</h2>
        {!c.env.TELEGRAM_BOT_TOKEN ? (
          <p class="hint">Add your bot token as described in the README. Then buyers get their order news on Telegram, and you get a message for every order and payment.</p>
        ) : (
          <>
            {s.bot_name && <p>Your bot is <a href={tgLink(s.bot_name)} target="_blank" rel="noopener">@{s.bot_name}</a>. {s.bot_chat ? 'Alerts reach you there.' : 'Press the button and then START, so alerts reach you.'}</p>}
            {s.bot_name && word && <a class={s.bot_chat ? 'btn' : 'btn main'} href={startLink(s, word)} target="_blank" rel="noopener">{s.bot_chat ? 'Send alerts to another Telegram account' : 'Get alerts on my Telegram'}</a>}
            {live ? (
              <form method="post" action="/admin/shop/bot"><button class={s.bot_name ? 'btn' : 'btn main'}>{s.bot_name ? 'Connect again' : 'Connect the bot'}</button></form>
            ) : <p class="hint">Connect the bot from the live shop. Telegram cannot reach this computer.</p>}
          </>
        )}
      </section>
      <section>
        <h2>Buyer accounts</h2>
        <p class="hint">{googleReady(c.env) ? 'Buyers can sign in with Google. This address must be listed in the Google console:' : 'Off. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as described in the README. In the Google console, list this address:'}</p>
        <p class="pre">{googleReturn(c)}</p>
      </section>      <form method="post" action="/admin/logout"><button class="btn">Sign out</button></form>
    </Page>,
  )
})

const PLAIN = ['upi_name', 'headline', 'intro', 'about', 'city', 'reply_text', 'pay_text', 'returns_text', 'custom_budgets', 'custom_terms', 'away_text', 'seller_name', 'seller_address', 'seller_contact'] as const
const NUMBERS = ['delivery', 'free_above', 'extra_days', 'hold_hours', 'custom_crochet', 'custom_painting', 'custom_decor'] as const

admin.post('/shop', async (c) => {
  const f = await fields(c)
  const s = c.get('s')
  const handle = cleanHandle(f('telegram'))
  // A typing mistake must not quietly close the shop, so keep the old username.
  const badHandle = !!f('telegram') && !handle
  const upi = cleanUpi(f('upi_id'))
  const badUpi = !!f('upi_id') && !upi
  const next: Partial<Settings> = { upi_id: badUpi ? s.upi_id : upi, telegram: badHandle ? s.telegram : handle, instagram: cleanProfile(f('instagram')), threads: cleanProfile(f('threads')), youtube: cleanProfile(f('youtube')), email: cleanEmail(f('email')), away: f('away') ? '1' : '', custom_off: f('custom_off') ? '1' : '' }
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
  return back(c, '/admin/shop', badUpi ? 'upi' : badHandle ? 'handle' : 'saved')
})

admin.post('/shop/bot', async (c) => back(c, '/admin/shop', (await connectBot(c.env, new URL(c.req.url).origin)) ? 'bot' : 'no_bot'))

import { Hono } from 'hono'
import { raw } from 'hono/html'
import { googleReady } from './auth'
import { alertLisha, news as sendNews, startLink } from './bot'
import { IdeaCard, OfferCard, askFor, custom } from './custom'
import { Field, Icon, NAME, Page } from './layout'
import { PAYING, STAGES, choices, daysFor, deliveryFor, dueNow, getOrder, holdAgain, holdState, open as notConfirmed, photoAt, placeOrder, priceBag, readBag, stageIndex, stepOf } from './orders'
import type { Bag, Buyer } from './orders'
import { CRAFTS, cleanPhone, day, fields, isDate, isOpen, iso, moment, money, plural, small, tgLink, today } from './lib'
import type { App, Ctx, Order, OrderEvent, Product, Settings } from './lib'
import { MAX_MISSING, claimPayment, cleanRef, upiLink } from './pay'
import { words } from './words'

// Drawn once, because a full shelf shows it on every card.
const PLUS = raw(String(<Icon name="plus" />))

const HEART = raw(String(<Icon name="heart" />))
/** Kept in the account, or on this phone for people without one. The script shows which ones are saved. */
const Heart = ({ p }: { p: Product }) => <button class="round heart" data-wish={p.id} aria-pressed="false" aria-label={`Save ${p.title}`}>{HEART}</button>

/** One short, true line about when and how a piece can be had. */
const shelfLine = (p: Product, s: Settings) => {
  if (p.kind === 'made') return `Made for you in ${plural(daysFor(p, s), 'day')}`
  if (p.stock === 0) return p.kind === 'one' ? 'Found its home' : 'All gone for now'
  if (p.available <= 0) return 'On hold for someone'
  return p.kind === 'one' ? 'Only one exists' : `${p.available} ready to send`
}

const Card = ({ p, s, eager }: { p: Product; s: Settings; eager?: boolean }) => (
  <li class={p.available > 0 ? 'card' : 'card gone'}>
    <a href={`/p/${p.slug}`}>
      <span class={`pic ${p.craft}`}>
        {p.image ? <img src={small(p.image)} alt="" width="480" height="600" loading={eager ? 'eager' : 'lazy'} /> : <span class="blank">Photo coming soon</span>}
        {!!p.sample && <em>Sample</em>}
      </span>
      <strong>{p.title}</strong>
      <span class="price">{money(p.price)}</span>
      <small>{shelfLine(p, s)}</small>
    </a>
    {p.available > 0 && !choices(p).length && (
      <button class="round add" data-add={p.id} data-title={p.title} data-image={p.image && small(p.image)} aria-label={`Add ${p.title} to bag`}>
        {PLUS}
      </button>
    )}
    <Heart p={p} />
  </li>
)

export const Grid = ({ list, s, eager = 0 }: { list: Product[]; s: Settings; eager?: number }) => (
  <ul class="grid">{list.map((p, i) => <Card p={p} s={s} eager={i < eager} />)}</ul>
)

// Ready pieces first, then her favourites, then the newest.
const ORDER = 'ORDER BY available > 0 DESC, featured DESC, id DESC'

type Query = { where: string; bind?: number }
type Filter = Query & { path: string; name: string; heading: string }
const FILTERS: Filter[] = [
  { path: '/shop', name: 'Everything', heading: 'Everything I have made', where: '1' },
  ...Object.entries(CRAFTS).map(([craft, x]) => ({ ...x, where: `craft = '${craft}'` })),
  { path: '/shop/under-500', name: 'Under ₹500', heading: 'Little things under ₹500', where: 'price < 500' },
  { path: '/shop/ready', name: 'Ready now', heading: 'Ready to send now', where: "kind != 'made' AND available > 0" },
]
/** Occasions with fewer than three pieces stay hidden, so no shelf looks empty. */
const loadFilters = async (db: D1Database): Promise<Filter[]> => {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.slug, o.name FROM occasions o JOIN product_occasions x ON x.occasion_id = o.id JOIN products p ON p.id = x.product_id
       WHERE p.live = 1 GROUP BY o.id HAVING COUNT(*) >= 3 ORDER BY o.sort, o.id`,
    )
    .all<{ id: number; slug: string; name: string }>()
  return [
    ...FILTERS,
    ...results.map((o) => ({
      path: `/shop/for/${o.slug}`, name: o.name, heading: o.name, bind: o.id,
      where: 'id IN (SELECT product_id FROM product_occasions WHERE occasion_id = ?)',
    })),
  ]
}
const listPieces = async (db: D1Database, f: Query, limit = 200) => {
  const q = db.prepare(`SELECT * FROM shelf WHERE live = 1 AND ${f.where} ${ORDER} LIMIT ${limit}`)
  return (await (f.bind === undefined ? q : q.bind(f.bind)).all<Product>()).results
}

const Chips = ({ list, at }: { list: Filter[]; at: string }) => (
  <nav class="chips" aria-label="Filter pieces">
    {list.map((f) => <a href={f.path} aria-current={f.path === at ? 'page' : undefined}>{f.name}</a>)}
  </nav>
)

const HowItWorks = ({ s }: { s: Settings }) => (
  <section class="how">
    <h2>How buying from me works</h2>
    <ol>
      <li><b>Fill your bag here.</b> You see the full price with delivery before you order.</li>
      <li><b>Pay by UPI.</b> Your order page shows my UPI ID and a button that opens your UPI app with the amount filled in. The money comes straight to me.</li>
      <li><b>I confirm and send it.</b> I check the payment and send you the tracking number{s.bot_name && ' on Telegram'}.{s.reply_text && ` ${s.reply_text}`}</li>
    </ol>
  </section>
)

// ---------- Pages ----------

export const shop = new Hono<App>()
shop.route('/', custom)

shop.get('/', async (c) => {
  const s = c.get('s')
  const [filters, pieces, paintings, decor, from] = await Promise.all([
    loadFilters(c.env.DB),
    listPieces(c.env.DB, { where: "craft = 'crochet'" }, 8),
    listPieces(c.env.DB, { where: "craft = 'painting' AND kind = 'one'" }, 8),
    listPieces(c.env.DB, { where: "craft = 'decor'" }, 8),
    c.env.DB.prepare('SELECT MIN(price) AS n FROM shelf WHERE live = 1 AND available > 0').first<number>('n'),
  ])
  return c.html(
    <Page c={c} title={NAME}>
      <section class="hero">
        <div>
          <h1>{s.headline}</h1>
          <p>{s.intro}</p>
          <a class="buy sun" href="#pieces">Shop now{from && `, from ${money(from)}`}</a>
          {!s.custom_off && <a class="more" href="/custom">Or tell me your own idea</a>}
        </div>
        {s.hero ? (
          <img class="photo" src={s.hero} srcset={`${small(s.hero)} 640w, ${s.hero} 1600w`} sizes="(min-width: 700px) 46vw, 92vw" alt="" fetchpriority="high" />
        ) : (
          <img src="/hero.webp" srcset="/hero-s.webp 720w, /hero.webp 1120w" sizes="(min-width: 700px) 46vw, 88vw" width="1120" height="1160" alt="Crocheted tulips and daisies with painted stems" fetchpriority="high" />
        )}
      </section>

      <section class="band" id="pieces">
        <h2>On my table right now</h2>
        <Chips list={filters.slice(1)} at="" />
        {pieces.length ? <Grid list={pieces} s={s} eager={2} /> : <p class="empty">New pieces are on the way. Come back soon.</p>}
        <a class="more" href="/shop">See everything</a>
      </section>

      {paintings.length > 0 && (
        <section class="wall">
          <h2>Paintings, and only one of each</h2>
          <p>I paint each canvas once, by hand. None of these are prints.</p>
          <ul class="rail" tabindex={0} aria-label="Paintings">{paintings.map((p) => <Card p={p} s={s} />)}</ul>
        </section>
      )}

      {decor.length > 0 && (
        <section class="band">
          <h2>{CRAFTS.decor.heading}</h2>
          <p>Old glass, clay and wood that I paint and seal by hand.</p>
          <Grid list={decor} s={s} />
          <a class="more" href={CRAFTS.decor.path}>See all painted decor</a>
        </section>
      )}

      <HowItWorks s={s} />

      <section class="lisha" id="lisha">
        {s.about_image && (
          <figure>
            <span><img src={s.about_image} srcset={`${small(s.about_image)} 640w, ${s.about_image} 1600w`} sizes="(min-width: 700px) 300px, 240px" alt="Lisha" loading="lazy" /><img src="/flower.svg" alt="" width="64" height="64" loading="lazy" /></span>
            <figcaption>{s.seller_name || 'Lisha'}{s.city && `, ${s.city}`}</figcaption>
          </figure>
        )}
        <div>
          <h2>Hello, I am Lisha</h2>
          {s.about.split(/\n+/).map((t) => <p>{t}</p>)}
          {s.city && !s.about_image && <p>I work from {s.city}.</p>}
          {s.instagram && <a class="more" href={`https://www.instagram.com/${s.instagram}/`} target="_blank" rel="noopener">See what I am making on Instagram</a>}
        </div>
      </section>

      {!s.custom_off && (
        <section class="custom">
          <h2>Want something you cannot see here?</h2>
          <p>Send me a photo or just describe it. I will tell you the price and the date, and you pay nothing until you say yes.</p>
          <a class="buy" href="/custom">Tell me your idea</a>
        </section>
      )}
    </Page>,
  )
})

shop.get('/shop/:kind?/:slug?', async (c) => {
  const s = c.get('s')
  const fixed = FILTERS.find((f) => f.path === c.req.path)
  const [filters, early] = await Promise.all([loadFilters(c.env.DB), fixed && listPieces(c.env.DB, fixed)])
  const filter = filters.find((f) => f.path === c.req.path)
  if (!filter) return c.notFound()
  const list = early ?? (await listPieces(c.env.DB, filter))
  return c.html(
    <Page c={c} title={`${filter.heading} | ${NAME}`} at={filter.path}>
      <section class="band">
        <h1>{filter.heading}</h1>
        <Chips list={filters} at={filter.path} />
        {list.length ? <Grid list={list} s={s} eager={4} /> : <p class="empty">Nothing here at the moment. <a href="/shop">See everything I have made</a>.</p>}
      </section>
    </Page>,
  )
})

shop.get('/p/:slug', async (c) => {
  const s = c.get('s')
  const p = await c.env.DB.prepare('SELECT * FROM shelf WHERE slug = ? AND live = 1').bind(c.req.param('slug')).first<Product>()
  if (!p) return c.notFound()
  const [images, more] = await Promise.all([
    c.env.DB.prepare('SELECT src FROM product_images WHERE product_id = ? ORDER BY sort, id').bind(p.id).all<{ src: string }>(),
    c.env.DB.prepare(`SELECT * FROM shelf WHERE live = 1 AND id != ? AND craft = ? AND available > 0 ${ORDER} LIMIT 4`).bind(p.id, p.craft).all<Product>(),
  ])
  const pics = images.results.map((i) => i.src)
  const options = choices(p)
  const can = p.available > 0
  const delivery = deliveryFor(s, p.price)
  const facts: [string, string][] = [
    ['Size', p.size],
    [p.craft === 'crochet' ? 'Yarn and filling' : 'Made with', p.materials],
    ['Time on my table', p.hours ? `About ${plural(p.hours, 'hour')}` : ''],
    ['Care', p.care],
  ]
  const ask = (text: string) => tgLink(s.telegram, `Hi Lisha, ${text} "${p.title}"? ${new URL(c.req.url).origin}/p/${p.slug}`)
  return c.html(
    <Page c={c} title={`${p.title} | ${NAME}`} description={p.description.slice(0, 160) || undefined} image={pics[0]} at={CRAFTS[p.craft].path}>
      <article class="piece">
        <div class="gallery">
          <ul class={p.craft} tabindex={pics.length > 1 ? 0 : undefined} aria-label="Photos">
            {pics.length ? pics.map((src, i) => (
              <li id={`pic-${i}`}>
                <img src={src} srcset={`${small(src)} 480w, ${src} 1200w`} sizes="(min-width: 700px) 50vw, 100vw" width="1000" height="1250" alt={`${p.title}, photo ${i + 1}`} {...(i ? { loading: 'lazy' } : { fetchpriority: 'high' })} />
              </li>
            )) : <li class="blank">Photo coming soon</li>}
          </ul>
          {pics.length > 1 && (
            <nav aria-label="Choose a photo">
              {pics.map((src, i) => <a href={`#pic-${i}`}><img src={small(src)} alt={`Photo ${i + 1}`} width="64" height="80" /></a>)}
            </nav>
          )}
        </div>

        <div class="about">
          <Heart p={p} />
          <h1>{p.title}</h1>
          <p class="price">{money(p.price)}</p>
          <p class="line">{shelfLine(p, s)}{can && p.kind !== 'made' && `, leaves me in ${plural(p.days, 'day')}`}</p>
          {!!p.sample && <p class="note">This is a sample piece, to show how the shop looks.</p>}

          {can ? (
            <form data-buy={p.id} data-title={p.title} data-image={pics[0] && small(pics[0])}>
              {options.length > 0 && (
                <fieldset>
                  <legend>{p.option_name || 'Choose one'}</legend>
                  {options.map((o, i) => <label class="pick"><input type="radio" name="choice" value={o} checked={i === 0} data-pic={`#pic-${photoAt(options, pics, o)}`} /><span>{o}</span></label>)}
                </fieldset>
              )}
              <button class="buy">Add to bag</button>
            </form>
          ) : p.stock === 0 && !s.custom_off ? (
            <a class="buy" href={askFor(p)}>Ask for one like it</a>
          ) : s.telegram ? (
            <a class="buy" href={ask(p.stock === 0 ? 'could you make one like' : 'could you tell me if this frees up:')} target="_blank" rel="noopener">
              <Icon name="send" /> {p.stock === 0 ? 'Ask for one like it' : 'Ask me if it frees up'}
            </a>
          ) : null}

          {can && !s.custom_off && <p><a href={askFor(p)}>Want it in another colour or size?</a></p>}
          {can && <ul class="promise">
            <li>{delivery ? `Delivery is ${money(delivery)}, so ${money(p.price + delivery)} in all.` : 'Delivery is free on this piece.'}</li>
            <li>Pay by UPI, straight to me. If I cannot send it, you get everything back.</li>
          </ul>}

          {p.description.split(/\n+/).filter(Boolean).map((t) => <p>{t}</p>)}
          <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p class="fine">{s.returns_text}</p>
          {s.telegram && <p><a href={ask('I have a question about')} target="_blank" rel="noopener">Ask me about this piece</a></p>}
        </div>
      </article>
      {can && (
        <div class="buybar" hidden>
          <span><b>{p.title}</b>{money(p.price)}</span>
          <button class="buy" data-buybar>Add to bag</button>
        </div>
      )}
      {more.results.length > 0 && <section class="band"><h2>From the same table</h2><Grid list={more.results} s={s} /></section>}
    </Page>,
  )
})

// ---------- Bag ----------

const BagLines = ({ bag }: { bag: Bag }) =>
  bag.lines.length === 0 ? (
    <div class="empty">
      <p>Your bag is empty.</p>
      <a class="buy" href="/shop">See everything I have made</a>
    </div>
  ) : (
    <>
      <input type="hidden" name="items" form="order" value={JSON.stringify(bag.lines.filter((l) => l.ok).map(({ id, choice, qty }) => ({ id, choice, qty })))} />
      <ul class="lines">
        {bag.lines.map((l) => (
          <li class={l.ok ? '' : 'gone'} data-line={l.id} data-choice={l.choice} data-qty={l.qty}>
            {l.image && <img src={small(l.image)} alt="" width="76" height="95" />}
            <div>
              <a href={`/p/${l.p.slug}`}>{l.p.title}</a>
              {l.choice && <small>{l.choice}</small>}
              {!l.ok && <small>Someone else has this one. It is not in your total.</small>}
              <div class="qty">
                {l.ok && l.p.kind !== 'one' && (
                  <>
                    <button type="button" data-step="-1" aria-label={`One less ${l.p.title}`} disabled={l.qty === 1}>−</button>
                    <span>{l.qty}</span>
                    <button type="button" data-step="1" aria-label={`One more ${l.p.title}`} disabled={l.qty >= l.max}>+</button>
                  </>
                )}
                <button type="button" class="link" data-step="0">Remove</button>
              </div>
            </div>
            <b>{l.ok && money(l.p.price * l.qty)}</b>
          </li>
        ))}
      </ul>
      <dl class="bill" data-ready={bag.total > 0 ? '1' : undefined}>
        <div><dt>Pieces</dt><dd>{money(bag.subtotal)}</dd></div>
        <div><dt>Delivery</dt><dd>{bag.delivery ? money(bag.delivery) : 'Free'}</dd></div>
        <div class="total"><dt>Total</dt><dd>{money(bag.total)}</dd></div>
      </dl>
      {bag.total > 0 && <p class="fine">Leaves me in about {plural(bag.days, 'day')} after your payment.</p>}
    </>
  )

type Errors = Partial<Record<keyof Buyer | 'form', string>>
const BagPage = ({ c, b, errors = {} }: { c: Ctx; b?: Buyer; errors?: Errors }) => {
  const s = c.get('s')
  const me = c.get('me')
  return (
    <Page c={c} title={`Your bag | ${NAME}`} hidden>
      <section class="bag">
        <h1>Your bag</h1>
        {errors.form && <p class="alert" role="alert">{errors.form}</p>}
        <div id="lines" aria-live="polite"><p class="empty">Opening your bag…</p></div>
        <form id="order" method="post" action="/order" hidden>
          <h2>Where is it going?</h2>
          <p class="trap" aria-hidden="true"><label>Leave this empty <input name="website" tabindex={-1} autocomplete="off" /></label></p>
          <Field name="name" label="Your name" value={b?.name} error={errors.name} autocomplete="name" required maxlength={80} />
          <Field name="phone" label="Phone number" hint="I only call or write about this order." value={b?.phone} error={errors.phone} type="tel" inputmode="tel" autocomplete="tel" required maxlength={20} />
          <p class={errors.address ? 'field bad' : 'field'}>
            <label for="address">Delivery address</label>
            <textarea id="address" name="address" rows={3} maxlength={400} required autocomplete="street-address" aria-describedby="address-hint">{b?.address}</textarea>
            <small id="address-hint">{errors.address ?? 'House, street, area, city and state.'}</small>
          </p>
          <Field name="pincode" label="PIN code" value={b?.pincode} error={errors.pincode} inputmode="numeric" autocomplete="postal-code" pattern="[1-9][0-9]{5}" required maxlength={6} />
          <Field name="needed_by" label="Need it by a date? (optional)" value={b?.needed_by} error={errors.needed_by} type="date" min={today()} />
          <label class="tick"><input type="checkbox" name="gift" value="1" checked={b?.gift} /> <span>It is a gift. Leave the price out of the parcel.</span></label>
          <p class="field gift">
            <label for="gift_note">What should I write on the card? (optional)</label>
            <textarea id="gift_note" name="gift_note" rows={3} maxlength={300}>{b?.gift_note}</textarea>
          </p>
          <p class="field">
            <label for="message">Anything else I should know? (optional)</label>
            <textarea id="message" name="message" rows={2} maxlength={500}>{b?.message}</textarea>
          </p>
          <p class="fine">{s.pay_text}</p>
          {isOpen(s) ? (
            <>
              <button class="buy wide">Place order and pay</button>
              <p class="fine">I hold ready pieces for {plural(s.hold_hours, 'hour')} while you pay. The next page shows my UPI ID and a button that opens your UPI app.{!me && googleReady(c.env) && <> You can order without an account, or <a href="/me/google?to=/bag">sign in with Google</a> to keep all your orders together.</>}</p>
            </>
          ) : (
            <p class="alert">{s.away ? s.away_text : 'Ordering is not open yet. Please come back soon.'}</p>
          )}
        </form>
      </section>
    </Page>
  )
}

/** Someone who is signed in does not type their address again. */
const lastBuyer = async (c: Ctx) => {
  const me = c.get('me')
  const o = me && (await c.env.DB.prepare(`SELECT o.name, k.phone, o.address, o.pincode FROM orders o JOIN customers k ON k.id = o.customer_id
    WHERE o.account_id = ? AND o.address != '' ORDER BY o.id DESC`).bind(me.id).first<Pick<Buyer, 'name' | 'phone' | 'address' | 'pincode'>>())
  return o ? { ...o, needed_by: '', gift: false, gift_note: '', message: '' } : undefined
}
shop.get('/bag', async (c) => c.html(<BagPage c={c} b={await lastBuyer(c)} />))

shop.post('/bag/lines', async (c) => {
  return c.html(<BagLines bag={await priceBag(c.env.DB, c.get('s'), readBag(await c.req.text()))} />)
})

shop.post('/order', async (c) => {
  const s = c.get('s')
  const f = await fields(c)
  const b: Buyer = {
    name: f('name', 80), phone: f('phone', 20), address: f('address', 400), pincode: f('pincode', 6), needed_by: f('needed_by', 10),
    gift: f('gift') === '1', gift_note: f('gift_note', 300), message: f('message', 500),
  }
  const again = (errors: Errors, status: 400 | 409 | 429 = 400) => c.html(<BagPage c={c} b={b} errors={errors} />, status)
  if (!isOpen(s) || f('website')) return again({})

  const phone = cleanPhone(b.phone)
  const errors: Errors = {
    ...(!b.name && { name: 'Please tell me your name.' }),
    ...(!phone && { phone: 'Please check this number. It should have 10 digits.' }),
    ...(b.address.length < 10 && { address: 'Please write the full address, so the parcel finds you.' }),
    ...(!/^[1-9]\d{5}$/.test(b.pincode) && { pincode: 'A PIN code has 6 digits.' }),
    ...(b.needed_by && !(/^\d{4}-\d\d-\d\d$/.test(b.needed_by) && isDate(b.needed_by) && b.needed_by >= today()) && { needed_by: 'Please choose a date from today onwards.' }),
  }
  if (Object.keys(errors).length) return again(errors)

  const { success } = await c.env.ORDER_LIMIT.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' })
  if (!success) return again({ form: 'That was a lot of orders in one minute. Please wait a little and try again.' }, 429)
  const items = readBag(f('items', 5000))
  const [waiting, bag] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM orders o JOIN customers k ON k.id = o.customer_id
       WHERE k.phone = ? AND o.status = 'new' AND o.paid = 0 AND o.hold_until > ? AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.status = 'claimed')`,
    ).bind(phone, iso()).first<number>('n'),
    priceBag(c.env.DB, s, items),
  ])
  if (waiting! >= 3) return again({ form: 'You already have three orders waiting for a payment. Please pay for one of those first.' }, 429)

  const asked = items.reduce((n, i) => n + i.qty, 0)
  const got = bag.lines.reduce((n, l) => n + (l.ok ? l.qty : 0), 0)
  if (!got) return again({ form: 'There is nothing in your bag that I can send right now.' })
  if (got !== asked) return again({ form: 'Something in your bag has just changed. Please check it and place the order again.' }, 409)

  const token = await placeOrder(c.env.DB, s, bag, { ...b, phone }, c.get('me')?.id ?? null)
  if (!token) return again({ form: 'Someone else has just taken a piece from your bag. Please check it and try again.' }, 409)
  const { origin } = new URL(c.req.url)
  c.executionCtx.waitUntil(Promise.all([alertLisha(c.env, s, token, 'New order. Nothing paid yet.', origin), sendNews(c.env, s, token, origin)]))
  return c.redirect(`/o/${token}?placed`, 303)
})

// ---------- Order page ----------

/** What the page says once after a button. */
const NOTES: Record<string, string> = {
  changed: 'This price changed or ended while you were reading. Here is where it stands now.',
  low: 'Please suggest a price that is lower than mine, but more than the delivery charge.',
  ref: 'That does not look right. The reference number has exactly 12 digits.',
  used: 'That number was already used for an order. Please check it in your payment app.',
  stop: 'I could not find several of your payments. Please contact me, and we will sort it out.',
  taken: 'I am sorry, someone else has taken one of these pieces.',
  address: 'Please write the full address and a PIN code with 6 digits.',
  text: 'Your photos did not come through, but the rest did. You can describe them to me, or send a new request.',
}

const PayCard = ({ o, s, amount }: { o: Order; s: Settings; amount: number }) => {
  const link = upiLink(s, o, amount)
  return (
    <section class="receipt pay" aria-label="Pay by UPI">
      <header><b>{money(amount)}</b><span>{o.code}</span></header>
      <a class="buy wide" href={link}>Pay {money(amount)} with my UPI app</a>
      <p>The button works on a phone. On a computer, or if it does not open, pay {money(amount)} to this UPI ID in your app:</p>
      <div class="upi">
        <span>UPI ID<b id="upi">{s.upi_id}</b></span>
        <button class="quiet" data-copy="#upi"><Icon name="copy" /> Copy</button>
      </div>
      {s.upi_name && <p>Your app shows the name <b>{s.upi_name}</b>. If it shows another name, stop and ask me.</p>}
      {o.missing < MAX_MISSING ? (
        <form method="post" action={`/o/${o.token}/paid`}>
          <Field name="ref" label="Paid? Type the 12-digit reference number" hint="Open the payment in your app. It is called UPI reference number, UTR or transaction ID." inputmode="numeric" autocomplete="off" required maxlength={20} />
          <button class="buy wide">I have paid</button>
        </form>
      ) : <p class="alert">{NOTES.stop}</p>}
      <p class="fine">Pay only to this UPI ID. I never send a QR code, and I never ask for your UPI PIN.</p>
    </section>
  )
}

/** Custom orders need an address only once there is something to send. The page can be shared, so it never shows the address. */
const AddressCard = ({ o }: { o: Order }) => {
  const form = (
    <form method="post" action={`/o/${o.token}/address`} class="stack">
      <p class="field">
        <label for="address">Delivery address</label>
        <textarea id="address" name="address" rows={3} maxlength={400} required autocomplete="street-address" />
      </p>
      <Field name="pincode" label="PIN code" inputmode="numeric" autocomplete="postal-code" pattern="[1-9][0-9]{5}" required maxlength={6} />
      <button class="quiet">Save the address</button>
    </form>
  )
  return o.address ? (
    <details><summary>Your address is saved{o.pincode && ` for ${o.pincode}`}. Change it</summary>{form}</details>
  ) : <section class="handoff"><h2>Where shall I send it?</h2>{form}</section>
}

shop.get('/o/:token', async (c) => {
  const s = c.get('s')
  const token = c.req.param('token')
  const [full, { results: news }] = await Promise.all([
    getOrder(c.env.DB, 'token', token),
    c.env.DB.prepare('SELECT * FROM order_events WHERE order_id = (SELECT id FROM orders WHERE token = ?) AND shared = 1 ORDER BY id DESC').bind(token).all<OrderEvent>(),
  ])
  if (!full) return c.notFound()
  const { order: o, items, custom: idea } = full
  const step = stepOf(o, idea)
  // Until it is confirmed, a custom order is only a question and an offer.
  const asking = idea && notConfirmed(o.status) ? idea : null
  const at = stageIndex(o.status)
  const hold = holdState(full)
  const ended = step === 'pay' && hold === 'ended'
  const over = o.status === 'delivered' || o.status === 'cancelled'
  const [title, lead] = words(full, s)
  const note = NOTES[c.req.query('note') ?? '']
  const fresh = c.req.query('placed') !== undefined || c.req.query('sent') !== undefined

  return c.html(
    <Page c={c} title={`${asking ? 'Your idea' : 'Order'} ${o.code} | ${NAME}`} hidden>
      <section class="order" data-placed={c.req.query('placed') !== undefined && '1'} data-sent={c.req.query('sent') !== undefined && '1'} data-order={fresh && !o.account_id && o.token}>
        {note && <p class="alert" role="alert">{note}</p>}
        <h1>{title}</h1>
        <p class="lead">{lead}</p>
        {step === 'sent' && o.tracking && (
          <div class="upi">
            <span>Tracking number<b id="tracking">{o.tracking}</b></span>
            <button class="quiet" data-copy="#tracking"><Icon name="copy" /> Copy</button>
          </div>
        )}
        {step === 'sent' && o.tracking_url && <p><a class="buy" href={o.tracking_url} target="_blank" rel="noopener">Follow my parcel</a></p>}
        {asking?.quoted_at && <OfferCard o={o} c={asking} title={items[0].title} />}

        {PAYING.includes(step) && !ended && s.upi_id && <PayCard o={o} s={s} amount={dueNow(o, idea)} />}
        {ended && (
          <div class="handoff">
            <form method="post" action={`/o/${o.token}/hold`}><button class="buy wide">Hold them again</button></form>
            <details>
              <summary>I have already paid</summary>
              <form method="post" action={`/o/${o.token}/paid`} class="stack">
                <Field name="ref" label="12-digit reference number" hint="I look for it in my bank. If your pieces are gone, you get everything back." inputmode="numeric" autocomplete="off" required maxlength={20} />
                <button class="quiet">Send it to me</button>
              </form>
            </details>
          </div>
        )}

        {s.bot_name && !over && (o.reach ? <p class="fine">News about this order also reaches you on Telegram.</p> : (
          <div class="handoff">
            <a class="quiet" href={startLink(s, o.token)} target="_blank" rel="noopener"><Icon name="send" /> Get news on Telegram</a>
            <p class="fine">Press START there. The bot sends you {PAYING.includes(step) ? 'the payment details, my confirmation' : 'my answer'} and the tracking number.</p>
          </div>
        ))}
        {idea && (asking ? !!asking.agreed_at : true) && !over && step !== 'sent' && <AddressCard o={o} />}

        {at > 0 && (
          <ol class="stages">
            {STAGES.map((x, i) => (
              <li class={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>{x.buyer}</li>
            ))}
          </ol>
        )}

        {news.length > 0 && (
          <section class="news">
            <h2>From my table</h2>
            {news.map((n) => (
              <figure>
                {n.image && <img src={n.image} srcset={`${small(n.image)} 640w, ${n.image} 1600w`} sizes="(min-width: 700px) 600px, 92vw" alt="" loading="lazy" />}
                <figcaption>{n.text} <time datetime={n.created_at}>{moment(n.created_at)}</time></figcaption>
              </figure>
            ))}
          </section>
        )}

        {!asking && <section class="receipt" aria-label="Your order">
          <header><b>{o.code}</b><span>{day(o.created_at)}</span></header>
          <ul>
            {items.map((i) => (
              <li>
                {i.image && <img src={small(i.image)} alt="" width="56" height="70" />}
                <span>{i.title}{i.choice && <small>{i.choice}</small>}{i.qty > 1 && <small>{i.qty} of these</small>}</span>
                <b>{money(i.price * i.qty)}</b>
              </li>
            ))}
          </ul>
          <dl class="bill">
            <div><dt>{o.pincode ? `Delivery to ${o.pincode}` : 'Delivery'}</dt><dd>{o.delivery ? money(o.delivery) : 'Free'}</dd></div>
            <div class="total"><dt>Total</dt><dd>{money(o.total)}</dd></div>
            {o.paid > 0 && <div><dt>Paid so far</dt><dd>{money(o.paid)}</dd></div>}
            {o.refunded > 0 && <div><dt>Sent back to you</dt><dd>{money(o.refunded)}</dd></div>}
          </dl>
          {o.needed_by && <p>Needed by {day(o.needed_by)}</p>}
          {!!o.gift && <p>A gift, so no price in the parcel.{o.gift_note && <q>{o.gift_note}</q>}</p>}
        </section>}
        {idea && <IdeaCard o={o} c={idea} />}
        <div class="keep">
          <p><b>Save this page.</b> It always shows where your order is. Anyone with the link can open it.</p>
          <button class="quiet" data-copy="#here"><Icon name="copy" /> Copy the link</button>
          <span class="sr" id="here">{`${new URL(c.req.url).origin}/o/${o.token}`}</span>
        </div>
        {s.telegram && <p><a href={tgLink(s.telegram, `Hi Lisha, I have a question about my order ${o.code}.`)} target="_blank" rel="noopener">Ask me about this order</a></p>}
      </section>
    </Page>,
  )
})

shop.post('/o/:token/paid', async (c) => {
  const token = c.req.param('token')
  const full = await getOrder(c.env.DB, 'token', token)
  if (!full) return c.notFound()
  const { order: o, custom } = full
  const go = (note = '') => c.redirect(`/o/${token}${note && `?note=${note}`}`, 303)
  // Tapping twice is fine: the second tap finds the payment already waiting for a check.
  if (!PAYING.includes(stepOf(o, custom))) return go()
  const ref = cleanRef((await fields(c))('ref', 40))
  if (!ref) return go('ref')
  const due = dueNow(o, custom)
  const said = await claimPayment(c.env.DB, o.id, ref, due)
  if (said === 'used' || said === 'stop') return go(said)
  if (said === 'claimed') {
    const { origin } = new URL(c.req.url)
    c.executionCtx.waitUntil(Promise.all([alertLisha(c.env, c.get('s'), token, `Check your bank for ${money(due)}\nReference ${ref}`, origin), sendNews(c.env, c.get('s'), token, origin)]))
  }
  return go()
})

shop.post('/o/:token/hold', async (c) => {
  const token = c.req.param('token')
  const full = await getOrder(c.env.DB, 'token', token)
  if (!full) return c.notFound()
  const held = holdState(full) !== 'ended' || (await holdAgain(c.env.DB, full.order.id, c.get('s').hold_hours))
  return c.redirect(`/o/${token}${held ? '' : '?note=taken'}`, 303)
})

shop.post('/o/:token/address', async (c) => {
  const token = c.req.param('token')
  const f = await fields(c)
  const [address, pincode] = [f('address', 400), f('pincode', 6)]
  if (address.length < 10 || !/^[1-9]\d{5}$/.test(pincode)) return c.redirect(`/o/${token}?note=address`, 303)
  await c.env.DB.prepare("UPDATE orders SET address = ?, pincode = ? WHERE token = ? AND status NOT IN ('sent', 'delivered', 'cancelled') AND id IN (SELECT order_id FROM requests)").bind(address, pincode, token).run()
  return c.redirect(`/o/${token}`, 303)
})
export const NotFound = ({ c }: { c: Ctx }) => (
  <Page c={c} title={`Not here | ${NAME}`} hidden>
    <section class="band">
      <h1>I cannot find that page.</h1>
      <p>The piece may have found its home, or the link may be cut short.</p>
      <a class="buy" href="/shop">See everything I have made</a>
    </section>
  </Page>
)

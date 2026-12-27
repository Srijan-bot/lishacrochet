import { Hono } from 'hono'
import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { STAGES, alertLisha, buyerMessage, choices, daysFor, deliveryFor, getOrder, holdState, photoAt, placeOrder, priceBag, readBag, stageIndex } from './orders'
import type { Bag, Buyer } from './orders'
import { CRAFTS, cleanPhone, code, day, fields, isDate, iso, moment, money, plural, small, tgLink, today } from './lib'
import type { App, Ctx, OrderEvent, Product, Settings } from './lib'

const NAME = 'Lisha Crocher and painting'

// ---------- Shared pieces ----------

const Icon = ({ name }: { name: 'bag' | 'plus' | 'send' | 'close' | 'copy' }) => {
  const d = {
    bag: 'M5 8h14l1 12H4L5 8Zm3.5 2.5V7a3.5 3.5 0 0 1 7 0v3.5',
    plus: 'M12 5v14M5 12h14',
    send: 'M21 4 3 11.2l6 2.3M21 4l-3.2 15.5L9 13.5M21 4 9 13.5m0 0V20l3.4-4.1',
    close: 'M6 6l12 12M18 6 6 18',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  }[name]
  return (
    <svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

// Drawn once, because a full shelf shows it on every card.
const PLUS = raw(String(<Icon name="plus" />))

type PageProps = { c: Ctx; title: string; description?: string; image?: string; at?: string; hidden?: boolean; children: Child }

const Page = ({ c, title, description, image = '/share.png', at, hidden, children }: PageProps) => {
  const s = c.get('s')
  const origin = new URL(c.req.url).origin
  const version = c.env.VERSION.id.slice(0, 8)
  return (
    <>
      {raw('<!DOCTYPE html>')}
      <html lang="en-IN">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <title>{title}</title>
          <meta name="description" content={description ?? s.intro} />
          {hidden && <meta name="robots" content="noindex" />}
          <meta name="theme-color" content="#C2185B" />
          <meta property="og:site_name" content={NAME} />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description ?? s.intro} />
          <meta property="og:image" content={origin + image} />
          <link rel="icon" href="/icon.svg" />
          <link rel="apple-touch-icon" href="/icon-180.png" />
          <link rel="manifest" href="/manifest.webmanifest" />
          <link rel="preload" href="/fonts/shrikhand.woff2" as="font" type="font/woff2" crossorigin="" />
          <link rel="stylesheet" href={`/shop.css?v=${version}`} />
          <script src={`/shop.js?v=${version}`} type="module"></script>
        </head>
        <body>
          <a class="skip" href="#main">Skip to the shop</a>
          {s.away && <p class="notice">{s.away_text}</p>}
          <header class="top">
            <a class="logo" href="/" aria-label={`${NAME}, home`}>
              <img src="/logo.svg" alt="" width="124" height="80" />
            </a>
            <nav aria-label="Shop">
              {Object.values(CRAFTS).map(({ path, name }) => <a href={path} aria-current={at === path ? 'page' : undefined}>{name}</a>)}
              <a class="wide-only" href="/#lisha">About me</a>
            </nav>
            <a class="bag-link" href="/bag">
              <Icon name="bag" />
              <span class="sr">Your bag</span>
              <b data-count hidden></b>
            </a>
          </header>
          <main id="main">{children}</main>
          <footer>
            <img src="/logo-white.svg" alt={NAME} width="190" height="122" loading="lazy" />
            <div>
              <h2>Good to know</h2>
              <p>{s.pay_text}</p>
              <p>{s.returns_text}</p>
              <p>
                Delivery is {money(s.delivery)}
                {s.free_above > 0 && `, and free on orders of ${money(s.free_above)} or more`}.
              </p>
              <p><a href="/#lisha">About me</a></p>
            </div>
            {(s.telegram || s.seller_name || s.seller_address || s.seller_contact) && <div>
              <h2>Reach me</h2>
              {s.telegram && (
                <p>
                  <a href={tgLink(s.telegram)}>@{s.telegram}</a> on Telegram. I only ever write from this account.
                </p>
              )}
              {s.seller_name && <p>{s.seller_name}</p>}
              {s.seller_address && <p>{s.seller_address}</p>}
              {s.seller_contact && <p>Questions or complaints: {s.seller_contact}</p>}
            </div>}
          </footer>
          <dialog class="sheet" id="added" aria-labelledby="added-title">
            <button class="round" data-close aria-label="Close"><Icon name="close" /></button>
            <img alt="" width="96" height="120" />
            <div>
              <h2 id="added-title">In your bag</h2>
              <p></p>
            </div>
            <a class="buy" href="/bag" autofocus>See my bag</a>
            <button class="quiet" data-close>Keep looking</button>
          </dialog>
        </body>
      </html>
    </>
  )
}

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
  </li>
)

const Grid = ({ list, s, eager = 0 }: { list: Product[]; s: Settings; eager?: number }) => (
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
      <li><b>Press Send on Telegram.</b> Your order is already typed out. It comes straight to me{s.telegram && `, @${s.telegram}`}.</li>
      <li><b>Pay after I confirm.</b> I check your pieces, tell you the date, and share how to pay. {s.reply_text}</li>
    </ol>
  </section>
)

// ---------- Pages ----------

export const shop = new Hono<App>()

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
        {s.about_image && <img src={s.about_image} srcset={`${small(s.about_image)} 640w, ${s.about_image} 1600w`} sizes="(min-width: 700px) 440px, 92vw" alt="Lisha" loading="lazy" />}
        <div>
          <h2>Hello, I am Lisha</h2>
          {s.about.split(/\n+/).map((t) => <p>{t}</p>)}
          {s.city && <p>I work from {s.city}.</p>}
        </div>
      </section>

      {s.telegram && (
        <section class="custom">
          <h2>Want something you cannot see here?</h2>
          <p>Tell me the colour, the size and the date you need it. I will tell you honestly if I can make it.</p>
          <a class="buy" href={tgLink(s.telegram, 'Hi Lisha, could you make something for me? ')} target="_blank" rel="noopener">
            <Icon name="send" /> Ask me on Telegram
          </a>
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
          ) : s.telegram ? (
            <a class="buy" href={ask(p.stock === 0 ? 'could you make one like' : 'could you tell me if this frees up:')} target="_blank" rel="noopener">
              <Icon name="send" /> {p.stock === 0 ? 'Ask for one like it' : 'Ask me if it frees up'}
            </a>
          ) : null}

          {can && <ul class="promise">
            <li>{delivery ? `Delivery is ${money(delivery)}, so ${money(p.price + delivery)} in all.` : 'Delivery is free on this piece.'}</li>
            <li>Pay nothing now. You confirm with me on Telegram{s.telegram && `, @${s.telegram}`}.</li>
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
      {bag.total > 0 && <p class="fine">Leaves me in about {plural(bag.days, 'day')} after I confirm.</p>}
    </>
  )

const Field = ({ name, label, hint, error, value, ...input }: { name: string; label: string; hint?: string; error?: string; value?: string; [k: string]: unknown }) => (
  <p class={error ? 'field bad' : 'field'}>
    <label for={name}>{label}</label>
    <input id={name} name={name} value={value} aria-describedby={hint || error ? `${name}-hint` : undefined} aria-invalid={error ? 'true' : undefined} {...input} />
    {(error || hint) && <small id={`${name}-hint`}>{error ?? hint}</small>}
  </p>
)

type Errors = Partial<Record<keyof Buyer | 'form', string>>
const BagPage = ({ c, b, errors = {} }: { c: Ctx; b?: Buyer; errors?: Errors }) => {
  const s = c.get('s')
  const open = s.telegram && !s.away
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
          <Field name="phone" label="Phone number" hint="I only call if your Telegram message does not reach me." value={b?.phone} error={errors.phone} type="tel" inputmode="tel" autocomplete="tel" required maxlength={20} />
          <Field name="pincode" label="Delivery PIN code" hint="You can send me the full address in our chat." value={b?.pincode} error={errors.pincode} inputmode="numeric" autocomplete="postal-code" pattern="[1-9][0-9]{5}" required maxlength={6} />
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
          {open ? (
            <>
              <button class="buy wide"><Icon name="send" /> Place order on Telegram</button>
              <p class="fine">Next you get an order number and a button that opens Telegram with your order typed out. Press Send there and it reaches me. You need the free Telegram app.</p>
            </>
          ) : (
            <p class="alert">{s.away ? s.away_text : 'Ordering is not open yet. Please come back soon.'}</p>
          )}
        </form>
      </section>
    </Page>
  )
}

shop.get('/bag', (c) => c.html(<BagPage c={c} />))

shop.post('/bag/lines', async (c) => {
  return c.html(<BagLines bag={await priceBag(c.env.DB, c.get('s'), readBag(await c.req.text()))} />)
})

shop.post('/order', async (c) => {
  const s = c.get('s')
  const f = await fields(c)
  const b: Buyer = {
    name: f('name', 80), phone: f('phone', 20), pincode: f('pincode', 6), needed_by: f('needed_by', 10),
    gift: f('gift') === '1', gift_note: f('gift_note', 300), message: f('message', 500),
  }
  const again = (errors: Errors, status: 400 | 409 | 429 = 400) => c.html(<BagPage c={c} b={b} errors={errors} />, status)
  if (!s.telegram || s.away || f('website')) return again({})

  const phone = cleanPhone(b.phone)
  const errors: Errors = {
    ...(!b.name && { name: 'Please tell me your name.' }),
    ...(!phone && { phone: 'Please check this number. It should have 10 digits.' }),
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
       WHERE k.phone = ? AND o.status = 'new' AND o.hold_until > ?`,
    ).bind(phone, iso()).first<number>('n'),
    priceBag(c.env.DB, s, items),
  ])
  if (waiting! >= 3) return again({ form: 'You already have three orders waiting for your Telegram message. Please send me those first.' }, 429)

  const asked = items.reduce((n, i) => n + i.qty, 0)
  const got = bag.lines.reduce((n, l) => n + (l.ok ? l.qty : 0), 0)
  if (!got) return again({ form: 'There is nothing in your bag that I can send right now.' })
  if (got !== asked) return again({ form: 'Something in your bag has just changed. Please check it and place the order again.' }, 409)

  const token = await placeOrder(c.env.DB, s, bag, { ...b, phone })
  if (!token) return again({ form: 'Someone else has just taken a piece from your bag. Please check it and try again.' }, 409)
  c.executionCtx.waitUntil(alertLisha(c.env, s, token, phone, new URL(c.req.url).origin))
  return c.redirect(`/o/${token}?placed`, 303)
})

// ---------- Order page ----------

shop.get('/o/:token', async (c) => {
  const s = c.get('s')
  const token = c.req.param('token')
  const [full, { results: news }] = await Promise.all([
    getOrder(c.env.DB, 'token', token),
    c.env.DB.prepare('SELECT * FROM order_events WHERE order_id = (SELECT id FROM orders WHERE token = ?) AND shared = 1 ORDER BY id DESC').bind(token).all<OrderEvent>(),
  ])
  if (!full) return c.notFound()
  const { order: o, items } = full
  const text = buyerMessage(full, new URL(c.req.url).origin)
  const at = stageIndex(o.status)
  const hold = holdState(full)
  const unsent = o.status === 'new' && !o.buyer_sent

  const [title, lead] = ({
    new: o.buyer_sent
      ? ['Thank you. Now it is my turn.', `I will look for your message and confirm ${code(o.id)} there. ${s.reply_text}`]
      : ['One step left. Press Send in Telegram.', `Order ${code(o.id)} is saved. I start on it when your message arrives.`],
    talking: ['I have your order.', `We are sorting out the details in our Telegram chat. ${s.pay_text}`],
    confirmed: ['Your order is confirmed.', 'It is next on my table.'],
    making: ['Your order is on my table.', 'I am making it or packing it right now.'],
    sent: ['Your order is on its way.', o.tracking ? `Tracking: ${o.tracking}` : 'I will share the tracking details in our chat.'],
    delivered: ['Your order has arrived.', 'I would love to see a photo of it in its new home.'],
    cancelled: ['This order is cancelled.', 'If that is a surprise, write to me on Telegram.'],
  } as const)[o.status]

  return c.html(
    <Page c={c} title={`Order ${code(o.id)} | ${NAME}`} hidden>
      <section class="order" data-placed={c.req.query('placed') === undefined ? undefined : '1'}>
        <h1>{title}</h1>
        <p class="lead">{lead}</p>

        {o.status === 'new' && s.telegram && (
          <div class="handoff">
            <a class={unsent ? 'buy wide' : 'quiet'} href={tgLink(s.telegram, text)} target="_blank" rel="noopener">
              <Icon name="send" /> {unsent ? 'Open Telegram and press Send' : 'Open Telegram again'}
            </a>
            {unsent && (
              <form method="post" action={`/o/${o.token}/sent`}>
                <button class="quiet">I have pressed Send</button>
              </form>
            )}
            <details>
              <summary>Telegram did not open?</summary>
              <p>Copy your order, find <b>@{s.telegram}</b> in Telegram, and paste it there.</p>
              <button class="quiet" data-copy="#draft"><Icon name="copy" /> Copy my order</button>
              <pre id="draft">{text}</pre>
            </details>
            <p class="fine">I only write from @{s.telegram}. If anyone else asks you to pay for this order, it is not me.</p>
          </div>
        )}
        {o.status !== 'new' && s.telegram && <p><a class="quiet" href={tgLink(s.telegram)} target="_blank" rel="noopener"><Icon name="send" /> Open our chat</a></p>}

        {at > 0 && (
          <ol class="stages">
            {STAGES.slice(1).map((x, i) => (
              <li class={i + 1 < at ? 'done' : i + 1 === at ? 'now' : ''} aria-current={i + 1 === at ? 'step' : undefined}>{x.buyer}</li>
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

        <section class="receipt" aria-label="Your order">
          <header><b>{code(o.id)}</b><span>{day(o.created_at)}</span></header>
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
            <div><dt>Delivery to {o.pincode}</dt><dd>{o.delivery ? money(o.delivery) : 'Free'}</dd></div>
            <div class="total"><dt>Total</dt><dd>{money(o.total)}</dd></div>
            {o.paid > 0 && <div><dt>Paid so far</dt><dd>{money(o.paid)}</dd></div>}
          </dl>
          {o.needed_by && <p>Needed by {day(o.needed_by)}</p>}
          {!!o.gift && <p>A gift, so no price in the parcel.{o.gift_note && <q>{o.gift_note}</q>}</p>}
          {hold !== 'none' && (
            <p class="hold">{hold === 'live' ? `Held for you until ${moment(o.hold_until)}.` : 'The hold has ended, so someone else may take these pieces. Message me and I will check.'}</p>
          )}
        </section>
        <p class="fine">Keep this page. It always shows where your order is.</p>
      </section>
    </Page>,
  )
})

shop.post('/o/:token/sent', async (c) => {
  await c.env.DB.prepare("UPDATE orders SET buyer_sent = 1 WHERE token = ? AND status = 'new'").bind(c.req.param('token')).run()
  return c.redirect(`/o/${c.req.param('token')}`, 303)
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

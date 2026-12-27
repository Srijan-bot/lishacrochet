import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cleanPhone, code, day, fields, isDate, iso, money, small, tgLink, today } from './lib'
import type { App, Ctx, Custom, CustomCraft, Order, Product, Settings } from './lib'
import { Field, Icon, NAME, Page } from './layout'
import { alertLisha, getOrder } from './orders'
import { MAKES, MAX_PHOTOS, SIZES, budgets, craftFor, customStage, offerEnds, saveIdea, savePictures, sayYes, startsAt, wishes } from './requests'
import type { Idea } from './requests'

export const custom = new Hono<App>()

const EMPTY: Idea = { craft: '', idea: '', size: '', colours: '', budget: '', needed_by: '', name: '', phone: '' }
type Errors = Partial<Record<keyof Idea | 'form', string>>

/** Optional answers to tap. Tapping the chosen one again clears it. */
const Taps = ({ name, label, options, value }: { name: string; label: string; options: string[]; value: string }) => (
  <fieldset data-part={name}>
    <legend>{label}</legend>
    {options.map((o) => <label class="pick"><input type="radio" name={name} value={o} checked={o === value} data-clears /><span>{o}</span></label>)}
  </fieldset>
)

type FormProps = { c: Ctx; i: Idea; like: Product | null; pics: Record<string, string>; errors?: Errors }
const CustomPage = ({ c, i, like, pics, errors = {} }: FormProps) => {
  const s = c.get('s')
  const closed = s.away ? s.away_text : s.custom_off ? 'I have all the custom work I can do well right now. Please come back soon, or look at what is ready.' : !s.telegram ? 'Ordering is not open yet. Please come back soon.' : ''
  return (
    <Page c={c} title={`Custom order | ${NAME}`} description="Tell me your idea and I will crochet it or paint it for you. You pay nothing until you like the price." at="/custom">
      <section class="ask-top">
        <h1>You think of it. I make it.</h1>
        <p>Crochet, a painting, a painted bottle or any other gift made by hand.</p>
        <ol>
          <li><b>Send me your idea</b> with a photo or in your own words.</li>
          <li><b>See your price</b> and the date it will be ready.</li>
          <li><b>Say yes</b> only if you like it. Until then you pay nothing.</li>
        </ol>
      </section>
      <section class="bag ask">
        <div data-part="form">{errors.form && <p class="alert" role="alert">{errors.form}</p>}</div>
        {closed ? (
          <div class="empty"><p class="alert">{closed}</p><a class="buy" href="/shop">See what I have made</a></div>
        ) : (
          <form id="idea" method="post" action="/custom" enctype="multipart/form-data">
            <p class="trap" aria-hidden="true"><label>Leave this empty <input name="website" tabindex={-1} autocomplete="off" /></label></p>
            {like && (
              <div class="like">
                {like.image && <img src={small(like.image)} alt="" width="64" height="80" />}
                <p>Something like <b>{like.title}</b><small>This one is {money(like.price)}. Yours depends on what you change.</small></p>
                <a href="/custom" aria-label="Start without this piece">Remove</a>
                <input type="hidden" name="like" value={like.slug} />
              </div>
            )}
            {like ? <input type="hidden" name="craft" value={like.craft} /> : <fieldset class={errors.craft ? 'makes bad' : 'makes'} data-part="craft">
              <legend>What shall I make?</legend>
              {(Object.keys(MAKES) as CustomCraft[]).map((craft) => (
                <label>
                  <input type="radio" name="craft" value={craft} checked={i.craft === craft} required />
                  <span>
                    {pics[craft] ? <img src={small(pics[craft])} alt="" width="160" height="110" /> : <img class="mark" src="/icon.svg" alt="" width="60" height="60" />}
                    <b>{MAKES[craft].name}</b>
                    {startsAt(s, craft) > 0 && <small>from {money(startsAt(s, craft))}</small>}
                  </span>
                </label>
              ))}
              {errors.craft && <small>{errors.craft}</small>}
            </fieldset>}
            <p class={errors.idea ? 'field bad' : 'field'} data-part="idea">
              <label for="idea-text">{like ? 'What should be different?' : 'What is your idea?'}</label>
              <textarea id="idea-text" name="idea" rows={4} maxlength={1500} required aria-describedby="idea-hint">{i.idea}</textarea>
              <small id="idea-hint">{errors.idea ?? (like ? 'For example: "The same, but in blue, and with my sister\'s name on it."' : 'For example: "A crochet elephant as big as my hand, grey and pink, for a new baby."')}</small>
            </p>
            <div class="ideas" data-ideas data-max={MAX_PHOTOS} hidden>
              <b id="photos-label">Have a picture? Add it.</b>
              <ul />
              <label class="quiet"><Icon name="plus" /> Add photos<input type="file" accept="image/*" multiple aria-describedby="photos-hint" /></label>
              <p class="fine" id="photos-hint">A photo, a screenshot or your own drawing, up to {MAX_PHOTOS}. They are for me only, and I delete them if we do not go ahead.</p>
              <p role="status" />
            </div>
            <h2>A little more helps me price it</h2>
            <p class="fine">Skip anything you are not sure about.</p>
            <Taps name="size" label="How big?" options={SIZES} value={i.size} />
            <Field name="colours" label="Which colours?" value={i.colours} maxlength={120} />
            <Field name="needed_by" label="When do you need it?" hint="Good work takes time. I will tell you honestly if I can make it by then." error={errors.needed_by} value={i.needed_by} type="date" min={today()} />
            {s.custom_budgets.trim() && <Taps name="budget" label="What would you like to spend?" options={budgets(s)} value={i.budget} />}
            <h2>Who should I send the price to?</h2>
            <Field name="name" label="Your name" value={i.name} error={errors.name} autocomplete="name" required maxlength={80} />
            <Field name="phone" label="Phone number" hint="So I can still reach you if your Telegram message gets lost." value={i.phone} error={errors.phone} type="tel" inputmode="tel" autocomplete="tel" required maxlength={20} />
            <button class="buy wide"><Icon name="send" /> Send my idea</button>
            <p class="fine">This is a question, not an order. Next you get a button that opens Telegram with your idea typed out. {s.reply_text}</p>
          </form>
        )}
      </section>
    </Page>
  )
}

const piece = async (db: D1Database, slug: string) => (slug ? db.prepare('SELECT * FROM shelf WHERE slug = ? AND live = 1').bind(slug).first<Product>() : null)
/** One picture for each craft, from what is in the shop. */
const craftPics = async (db: D1Database) => {
  const { results } = await db.prepare("SELECT craft, image, MAX(featured * 1000000 + id) FROM shelf WHERE live = 1 AND image != '' GROUP BY craft").all<{ craft: string; image: string }>()
  return Object.fromEntries(results.map((r) => [r.craft, r.image]))
}

custom.get('/custom', async (c) => {
  const [like, pics] = await Promise.all([piece(c.env.DB, c.req.query('like') ?? ''), craftPics(c.env.DB)])
  return c.html(<CustomPage c={c} i={EMPTY} like={like} pics={pics} />)
})

custom.post('/custom', bodyLimit({ maxSize: 16_000_000 }), async (c) => {
  const s = c.get('s')
  const [f, body] = await Promise.all([fields(c), c.req.parseBody({ all: true })])
  const pick = (name: string, options: string[]) => (options.includes(f(name)) ? f(name) : '')
  const i: Idea = {
    craft: craftFor(f('craft')), idea: f('idea', 1500), size: pick('size', SIZES), colours: f('colours', 120), budget: pick('budget', budgets(s)),
    needed_by: f('needed_by', 10), name: f('name', 80), phone: f('phone', 20),
  }
  const like = await piece(c.env.DB, f('like'))
  const again = async (errors: Errors, status: 400 | 429 = 400) => c.html(<CustomPage c={c} i={i} like={like} pics={await craftPics(c.env.DB)} errors={errors} />, status)
  if (!s.telegram || s.away || s.custom_off || f('website')) return again({})

  const phone = cleanPhone(i.phone)
  const errors: Errors = {
    ...(!i.craft && { craft: 'Please choose one. If you are not sure, take the closest.' }),
    ...(i.idea.length < 5 && { idea: 'Please tell me a little about it, even one line.' }),
    ...(!i.name && { name: 'Please tell me your name.' }),
    ...(!phone && { phone: 'Please check this number. It should have 10 digits.' }),
    ...(i.needed_by && !(/^\d{4}-\d\d-\d\d$/.test(i.needed_by) && isDate(i.needed_by) && i.needed_by >= today()) && { needed_by: 'Please choose a date from today onwards.' }),
  }
  if (Object.keys(errors).length) return again(errors)

  const { success } = await c.env.ORDER_LIMIT.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' })
  if (!success) return again({ form: 'That was a lot in one minute. Please wait a little and try again.' }, 429)
  const waiting = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM requests r JOIN orders o ON o.id = r.order_id JOIN customers k ON k.id = o.customer_id
     WHERE k.phone = ? AND r.quoted_at = '' AND o.status = 'new'`,
  ).bind(phone).first<number>('n')
  if (waiting! >= 3) return again({ form: 'I already have three ideas from you waiting for a price. Let me answer those first.' }, 429)

  const token = await saveIdea(c.env.DB, { ...i, craft: i.craft as CustomCraft, phone }, like)
  const files = (name: string) => [body[name] ?? []].flat().filter((v): v is File => v instanceof File && v.size > 0)
  const kept = await savePictures(c.env, token, files('large'), files('small'))
  c.executionCtx.waitUntil(alertLisha(c.env, s, token, phone, new URL(c.req.url).origin))
  return c.redirect(`/o/${token}?sent=${kept ? 'all' : 'text'}`, 303)
})

custom.post('/o/:token/yes', async (c) => {
  const token = c.req.param('token')
  const f = await fields(c)
  const full = await getOrder(c.env.DB, 'token', token)
  if (!full?.custom) return c.notFound()
  if (offerEnds(full.custom) > iso() && (await sayYes(c.env.DB, full.order.id, f('seen', 40), 'The buyer said yes on their page'))) {
    const phone = await c.env.DB.prepare('SELECT phone FROM customers WHERE id = ?').bind(full.order.customer_id).first<string>('phone')
    c.executionCtx.waitUntil(alertLisha(c.env, c.get('s'), token, phone!, new URL(c.req.url).origin))
    return c.redirect(`/o/${token}`, 303)
  }
  // Tapping twice is fine. Anything else means the offer is not the one they saw.
  return c.redirect(`/o/${token}${full.custom.agreed_at ? '' : '?changed'}`, 303)
})

// ---------- On the buyer's page ----------

/** What the page says until the first payment confirms a custom order. */
export const customWords = (o: Order, c: Custom, s: Settings): [string, string] => {
  switch (customStage(c)) {
    case 'price':
      return o.buyer_sent
        ? ['Thank you. I am looking at your idea.', `Your price will show up on this page. Nothing to pay until you say yes. ${s.reply_text}`]
        : ['Your idea is saved. Now press Send in Telegram.', 'Then we can talk about it there. Your price will show up on this page, and you pay nothing until you say yes.']
    case 'yes':
      return offerEnds(c) > iso() ? ['Here is your price.', 'Say yes if you like it. If something is not right, tell me and I will change it.'] : ['This price has ended.', 'Yarn, paint and my free days change. Ask me, and I will give you a new one.']
    default:
      return ['You said yes. Thank you!', `I start as soon as your first payment of ${money(c.advance || o.total)} is here. I share the payment details in our Telegram chat, and only there.`]
  }
}

export const OfferCard = ({ o, c, s, title, origin }: { o: Order; c: Custom; s: Settings; title: string; origin: string }) => {
  const stage = customStage(c)
  const open = stage === 'yes' && offerEnds(c) > iso()
  const page = `${origin}/o/${o.token}`
  const write = (text: string) => tgLink(s.telegram, `Hi Lisha, ${text}\n${page}`)
  return (
    <section class="receipt offer" aria-label="Your price">
      <header><b>{money(o.total)}</b><span>{code(o.id)}</span></header>
      <h2>{title}</h2>
      <dl class="bill">
        <div><dt>{MAKES[c.craft].name}, made for you</dt><dd>{money(o.subtotal)}</dd></div>
        <div><dt>Delivery</dt><dd>{o.delivery ? money(o.delivery) : 'Free'}</dd></div>
        <div><dt>Ready by</dt><dd>{day(c.ready_by)}</dd></div>
        <div class="total"><dt>To start</dt><dd>{money(c.advance || o.total)}</dd></div>
        {c.advance > 0 && c.advance < o.total && <div><dt>When it is ready</dt><dd>{money(o.total - c.advance)}</dd></div>}
      </dl>
      {c.includes.split(/\n+/).filter(Boolean).map((t) => <p>{t}</p>)}
      {open && (
        <form method="post" action={`/o/${o.token}/yes`}>
          <input type="hidden" name="seen" value={c.quoted_at} />
          <button class="buy wide">Yes, make it</button>
        </form>
      )}
      {s.telegram && (stage === 'yes' ? (
        <a class="quiet" href={write(open ? `about ${code(o.id)}: could you change ` : `could you give me a new price for ${code(o.id)}?`)} target="_blank" rel="noopener"><Icon name="send" /> {open ? 'Ask for a change' : 'Ask for a new price'}</a>
      ) : (
        <a class="buy wide" href={write(`I said yes to ${code(o.id)}, ${title}. How can I pay?`)} target="_blank" rel="noopener"><Icon name="send" /> Tell me on Telegram</a>
      ))}
      {open && <p class="fine">You pay nothing by tapping yes. This price is good until {day(offerEnds(c))}.</p>}
    </section>
  )
}

export const IdeaCard = ({ o, c }: { o: Order; c: Custom }) => (
  <section class="idea-card">
    <h2>Your idea</h2>
    {c.photos.length > 0 && <ul class="shots">{c.photos.map((src, n) => <li><a href={src} target="_blank"><img src={small(src)} alt={`Your photo ${n + 1}`} width="110" height="137" /></a></li>)}</ul>}
    <p class="pre">{c.idea}</p>
    <dl class="bill">
      <div><dt>What</dt><dd>{MAKES[c.craft].name}</dd></div>
      {wishes(o, c).map(([k, v]) => <div><dt>{k}</dt><dd>{k === 'Like' && c.like_slug ? <a href={`/p/${c.like_slug}`}>{v}</a> : v}</dd></div>)}
    </dl>
  </section>
)

/** The way from a piece in the shop to a custom order. */
export const askFor = (p: Product) => `/custom?like=${p.slug}`

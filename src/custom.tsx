import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { googleReady } from './auth'
import { alertLisha, news } from './bot'
import { cleanPhone, day, fields, isDate, isOpen, iso, money, small, today } from './lib'
import type { App, Ctx, Custom, CustomCraft, Order, Product } from './lib'
import { Field, Icon, NAME, Page } from './layout'
import { getOrder } from './orders'
import { removePhotos, sizes } from './photos'
import { MAKES, MAX_PHOTOS, SIZES, attachPictures, budgets, craftFor, getDraft, offerEnds, saveDraft, saveIdea, sayYes, startsAt, storePictures, suggestPrice, wishes } from './requests'
import type { Draft, Idea } from './requests'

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

type FormProps = { c: Ctx; i: Idea; like: Product | null; pics: Record<string, string>; draft?: Draft | null; errors?: Errors }
const CustomPage = ({ c, i, like, pics, draft, errors = {} }: FormProps) => {
  const s = c.get('s')
  const closed = s.away ? s.away_text : s.custom_off ? 'I have all the custom work I can do well right now. Please come back soon, or look at what is ready.' : !isOpen(s) ? 'Ordering is not open yet. Please come back soon.' : ''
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
                <a href={draft ? `/custom?draft=${draft.id}&plain=1` : '/custom'} aria-label="Start without this piece">Remove</a>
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
            {draft && <input type="hidden" name="draft" value={draft.id} />}
            <div class="ideas" data-ideas data-max={MAX_PHOTOS} data-kept={JSON.stringify(draft?.photos ?? [])} hidden>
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
            <Field name="phone" label="Phone number" hint="So I can reach you if you do not see my answer." value={i.phone} error={errors.phone} type="tel" inputmode="tel" autocomplete="tel" required maxlength={20} />
            <button class="buy wide"><Icon name="send" /> Send my idea</button>
            <p class="fine">This is a question, not an order. Next you get a page where my price shows up.{s.reply_text && ` ${s.reply_text}`}</p>
            {c.get('me') ? (
              <button class="quiet" formaction="/custom/draft" formnovalidate>{draft ? 'Save my changes' : 'Save as a draft'}</button>
            ) : googleReady(c.env) && (
              <p class="fine">Not finished? Your words stay on this phone. <a href="/me/google?to=/custom">Sign in with Google</a> to save drafts with photos.</p>
            )}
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
  const [draft, pics] = await Promise.all([getDraft(c.env.DB, c.get('me')?.id, Number(c.req.query('draft'))), craftPics(c.env.DB)])
  const like = await piece(c.env.DB, c.req.query('plain') ? '' : (draft?.like_slug ?? c.req.query('like') ?? ''))
  return c.html(<CustomPage c={c} i={{ ...EMPTY, ...draft?.idea }} like={like} pics={pics} draft={draft} />)
})

/** The form as it was sent, with its photos and the draft it came from. */
const readForm = async (c: Ctx) => {
  const s = c.get('s')
  const [f, body] = await Promise.all([fields(c), c.req.parseBody({ all: true })])
  const pick = (name: string, options: string[]) => (options.includes(f(name)) ? f(name) : '')
  const i: Idea = {
    craft: craftFor(f('craft')), idea: f('idea', 1500), size: pick('size', SIZES), colours: f('colours', 120), budget: pick('budget', budgets(s)),
    needed_by: f('needed_by', 10), name: f('name', 80), phone: f('phone', 20),
  }
  const list = (name: string) => [body[name] ?? []].flat()
  const files = (name: string) => list(name).filter((v): v is File => v instanceof File && v.size > 0)
  const [like, draft] = await Promise.all([piece(c.env.DB, f('like')), getDraft(c.env.DB, c.get('me')?.id, Number(f('draft')))])
  // Only photos that already belong to this draft count, so nobody can claim or delete someone else's.
  const kept = draft ? draft.photos.filter((src) => list('kept').includes(src)) : []
  const dropped = draft ? draft.photos.filter((src) => !kept.includes(src)) : []
  const store = async () => {
    const { photos, all } = await storePictures(c.env, files('large'), files('small'), MAX_PHOTOS - kept.length)
    return { photos: [...kept, ...photos], all }
  }
  return { f, i, like, draft, dropped, store }
}
const limited = async (c: Ctx) => !(await c.env.ORDER_LIMIT.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' })).success

custom.post('/custom', bodyLimit({ maxSize: 16_000_000 }), async (c) => {
  const s = c.get('s')
  const { f, i, like, draft, dropped, store } = await readForm(c)
  const again = async (errors: Errors, status: 400 | 429 = 400) => c.html(<CustomPage c={c} i={i} like={like} pics={await craftPics(c.env.DB)} draft={draft} errors={errors} />, status)
  if (!isOpen(s) || s.custom_off || f('website')) return again({})

  const phone = cleanPhone(i.phone)
  const errors: Errors = {
    ...(!i.craft && { craft: 'Please choose one. If you are not sure, take the closest.' }),
    ...(i.idea.length < 5 && { idea: 'Please tell me a little about it, even one line.' }),
    ...(!i.name && { name: 'Please tell me your name.' }),
    ...(!phone && { phone: 'Please check this number. It should have 10 digits.' }),
    ...(i.needed_by && !(/^\d{4}-\d\d-\d\d$/.test(i.needed_by) && isDate(i.needed_by) && i.needed_by >= today()) && { needed_by: 'Please choose a date from today onwards.' }),
  }
  if (Object.keys(errors).length) return again(errors)

  if (await limited(c)) return again({ form: 'That was a lot in one minute. Please wait a little and try again.' }, 429)
  const waiting = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM requests r JOIN orders o ON o.id = r.order_id JOIN customers k ON k.id = o.customer_id
     WHERE k.phone = ? AND r.quoted_at = '' AND o.status = 'new'`,
  ).bind(phone).first<number>('n')
  if (waiting! >= 3) return again({ form: 'I already have three ideas from you waiting for a price. Let me answer those first.' }, 429)

  const token = await saveIdea(c.env.DB, { ...i, craft: i.craft as CustomCraft, phone }, like, c.get('me')?.id ?? null)
  const { photos, all } = await store()
  await attachPictures(c.env.DB, token, photos)
  // The photos now belong to the request, so the draft goes without them.
  if (draft) await c.env.DB.prepare('DELETE FROM drafts WHERE id = ?').bind(draft.id).run()
  if (dropped.length) await removePhotos(c.env, dropped.flatMap(sizes))
  const { origin } = new URL(c.req.url)
  c.executionCtx.waitUntil(Promise.all([alertLisha(c.env, s, token, 'New idea for a custom piece. It needs your price.', origin), news(c.env, s, token, origin)]))
  return c.redirect(`/o/${token}?sent${all ? '' : '&note=text'}`, 303)
})

custom.post('/custom/draft', bodyLimit({ maxSize: 16_000_000 }), async (c) => {
  const me = c.get('me')
  if (!me) return c.redirect('/me', 303)
  const { i, like, draft, dropped, store } = await readForm(c)
  const again = async (form: string, status: 400 | 429) => c.html(<CustomPage c={c} i={i} like={like} pics={await craftPics(c.env.DB)} draft={draft} errors={{ form }} />, status)
  if (await limited(c)) return again('That was a lot in one minute. Please wait a little and try again.', 429)
  const { photos, all } = await store()
  if (!(await saveDraft(c.env.DB, me.id, draft?.id ?? 0, { idea: i, like_slug: like?.slug ?? '', photos }))) {
    if (photos.length) await removePhotos(c.env, photos.flatMap(sizes))
    return again('You already have ten drafts. Please send or delete one first.', 400)
  }
  if (dropped.length) await removePhotos(c.env, dropped.flatMap(sizes))
  return c.redirect(`/me?note=${all ? 'draft' : 'draft_text'}`, 303)
})

custom.post('/o/:token/yes', async (c) => {
  const token = c.req.param('token')
  const f = await fields(c)
  const full = await getOrder(c.env.DB, 'token', token)
  if (!full?.custom) return c.notFound()
  if (offerEnds(full.custom) > iso() && (await sayYes(c.env.DB, full.order.id, f('seen', 40), 'The buyer said yes on their page'))) {
    const { origin } = new URL(c.req.url)
    c.executionCtx.waitUntil(Promise.all([alertLisha(c.env, c.get('s'), token, 'They said yes to your price. Next they pay.', origin), news(c.env, c.get('s'), token, origin)]))
    return c.redirect(`/o/${token}`, 303)
  }
  // Tapping twice is fine. Anything else means the offer is not the one they saw.
  return c.redirect(`/o/${token}${full.custom.agreed_at ? '' : '?note=changed'}`, 303)
})

custom.post('/o/:token/price', async (c) => {
  const token = c.req.param('token')
  const f = await fields(c)
  const full = await getOrder(c.env.DB, 'token', token)
  if (!full?.custom) return c.notFound()
  const { order: o, custom: idea } = full
  const price = Math.round(Number(f('price', 12).replace(/[^\d.]/g, '')) || 0)
  if (idea.quoted_at === f('seen', 40) && !(price > o.delivery && price < o.total)) return c.redirect(`/o/${token}?note=low`, 303)
  if (offerEnds(idea) > iso() && (await suggestPrice(c.env.DB, o.id, f('seen', 40), price, f('why', 300)))) {
    c.executionCtx.waitUntil(alertLisha(c.env, c.get('s'), token, `They suggest ${money(price)} instead of ${money(o.total)}.${f('why', 300) && `\n"${f('why', 300)}"`}`, new URL(c.req.url).origin))
    return c.redirect(`/o/${token}`, 303)
  }
  return c.redirect(`/o/${token}${idea.counter ? '' : '?note=changed'}`, 303)
})

// ---------- On the buyer's page ----------

export const OfferCard = ({ o, c, title }: { o: Order; c: Custom; title: string }) => {
  const open = !c.agreed_at && offerEnds(c) > iso()
  return (
    <section class="receipt offer" aria-label="Your price">
      <header><b>{money(o.total)}</b><span>{o.code}</span></header>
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
          <button class="buy wide">Yes, make it for {money(o.total)}</button>
        </form>
      )}
      {open && !c.counter && !c.final && (
        <details>
          <summary>Suggest another price</summary>
          <form method="post" action={`/o/${o.token}/price`} class="stack">
            <input type="hidden" name="seen" value={c.quoted_at} />
            <Field name="price" label="What would you like to pay in rupees?" hint="For everything, delivery included. You can suggest a price once. If I agree, you can pay straight away." inputmode="numeric" autocomplete="off" required maxlength={9} />
            <Field name="why" label="What could be simpler or smaller? (optional)" maxlength={300} />
            <button class="quiet">Send my price</button>
          </form>
        </details>
      )}
      {open && <p class="fine">You pay nothing by tapping yes. {c.final ? 'This is my last price, and it' : 'This price'} is good until {day(offerEnds(c))}.</p>}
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

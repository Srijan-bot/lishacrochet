import { CRAFTS, code, day, iso, money } from './lib'
import type { Bindings, Custom, CustomCraft, Order, Product, Settings } from './lib'
import { isPhoto, looksLikePhoto, removePhotos, savePhoto, sizes } from './photos'

// Custom orders: the buyer sends an idea, Lisha answers with a price, the buyer says yes, and the first payment confirms it.
// From then on it is an order like any other.

export const MAKES: Record<CustomCraft, { name: string; title: string }> = {
  crochet: { name: 'Crochet', title: 'Custom crochet piece' },
  painting: { name: 'Painting', title: 'Custom painting' },
  decor: { name: 'Painted decor', title: 'Custom painted piece' },
  other: { name: 'Something else', title: 'Custom handmade gift' },
}
/** Sizes anyone can picture. Few buyers know crochet sizes in centimetres. */
export const SIZES = ['Fits in my palm', 'Like a mug', 'Like a cushion', 'Bigger', 'You decide']
export const MAX_PHOTOS = 4
export const budgets = (s: Settings) => [...s.custom_budgets.split('\n').map((b) => b.trim()).filter(Boolean), 'Not sure, tell me']
export const startsAt = (s: Settings, craft: CustomCraft) => (craft === 'other' ? 0 : s[`custom_${craft}`])

export type Idea = {
  craft: CustomCraft | ''; idea: string; size: string; colours: string; budget: string
  needed_by: string; name: string; phone: string
}

/** Saves the idea as an order without a price. Returns the address of its page. */
export const saveIdea = async (db: D1Database, i: Idea & { craft: CustomCraft }, like: Product | null) => {
  const token = crypto.randomUUID().replaceAll('-', '')
  const mine = '(SELECT id FROM orders WHERE token = ?1)'
  await db.batch([
    db.prepare('INSERT INTO customers (phone, name) VALUES (?, ?) ON CONFLICT (phone) DO NOTHING').bind(i.phone, i.name),
    db
      .prepare(
        `INSERT INTO orders (token, customer_id, name, pincode, needed_by, subtotal, delivery, hold_until)
         VALUES (?1, (SELECT id FROM customers WHERE phone = ?2), ?3, '', ?4, 0, 0, ?5)`,
      )
      .bind(token, i.phone, i.name, i.needed_by, iso()),
    db.prepare(`INSERT INTO order_items (order_id, title, image, price, qty) VALUES (${mine}, ?2, ?3, 0, 1)`).bind(token, MAKES[i.craft].title, like?.image ?? ''),
    db
      .prepare(`INSERT INTO requests (order_id, craft, idea, like_id, like_title, size, colours, budget) VALUES (${mine}, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`)
      .bind(token, i.craft, i.idea, like?.id ?? null, like?.title ?? '', i.size, i.colours, i.budget),
  ])
  return token
}

/** Keeps the buyer's pictures with the request. Returns false when any of them could not be kept. */
export const savePictures = async (env: Bindings, token: string, large: File[], little: File[]) => {
  const good = (f: File) => f.size < 4_000_000 && looksLikePhoto(f)
  const saved = await Promise.all(
    large.slice(0, MAX_PHOTOS).map(async (f, i) => (isPhoto(f, little[i]) && (await good(f)) && (await good(little[i])) ? savePhoto(env, f, little[i]) : null)),
  )
  const photos = saved.filter((src) => src !== null)
  if (photos.length) {
    const mine = '(SELECT id FROM orders WHERE token = ?1)'
    await env.DB.batch([
      env.DB.prepare(`UPDATE requests SET photos = ?2 WHERE order_id = ${mine}`).bind(token, JSON.stringify(photos)),
      env.DB.prepare(`UPDATE order_items SET image = ?2 WHERE order_id = ${mine}`).bind(token, photos[0]),
    ])
  }
  return photos.length === large.length
}

/** A closed request has no need for someone's family photos. */
export const forgetPictures = async (env: Bindings, c: Custom) => {
  if (!c.photos.length) return
  await env.DB.batch([
    env.DB.prepare("UPDATE order_items SET image = '' WHERE order_id = ? AND image IN (SELECT value FROM json_each(?))").bind(c.order_id, JSON.stringify(c.photos)),
    env.DB.prepare("UPDATE requests SET photos = '[]' WHERE order_id = ?").bind(c.order_id),
  ])
  await removePhotos(env, c.photos.flatMap(sizes))
}

// ---------- The offer ----------

const OFFER_DAYS = 7
export const offerEnds = (c: Custom) => iso(Date.parse(c.quoted_at) + OFFER_DAYS * 86_400_000)

/** Where a custom order stands before it is confirmed. */
export const customStage = (c: Pick<Custom, 'quoted_at' | 'agreed_at'>) => (!c.quoted_at ? 'price' : !c.agreed_at ? 'yes' : 'payment')
export const CUSTOM_STAGES = { price: 'Needs your price', yes: 'Waiting for their yes', payment: 'Waiting for their payment' }

export type Offer = { title: string; price: number; delivery: number; advance: number; ready_by: string; includes: string }

/** Sends or changes the offer. A changed offer needs a new yes. */
export const makeOffer = (db: D1Database, id: number, o: Offer) => {
  // The first statement moves the order on, so the others only run while it is still open.
  const open = "EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'talking')"
  return db.batch([
    db.prepare("UPDATE orders SET status = 'talking', subtotal = ?2, delivery = ?3 WHERE id = ?1 AND status IN ('new', 'talking')").bind(id, o.price, o.delivery),
    db.prepare(`UPDATE order_items SET title = ?2, price = ?3 WHERE order_id = ?1 AND ${open}`).bind(id, o.title, o.price),
    db
      .prepare(`UPDATE requests SET advance = ?2, ready_by = ?3, includes = ?4, quoted_at = ?5, agreed_at = '' WHERE order_id = ?1 AND ${open}`)
      .bind(id, Math.min(o.advance, o.price + o.delivery), o.ready_by, o.includes, new Date().toISOString()),
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?2 WHERE ${open}`).bind(id, `Price given: ${money(o.price + o.delivery)}, ready by ${day(o.ready_by)}`),
  ])
}

/** Says yes to exactly the offer that was on the screen. Returns false when it has changed or ended since. */
export const sayYes = async (db: D1Database, id: number, seen: string, note: string) => {
  const still = "EXISTS (SELECT 1 FROM orders o JOIN requests r ON r.order_id = o.id WHERE o.id = ?1 AND o.status = 'talking' AND r.quoted_at = ?2 AND r.quoted_at != '' AND r.agreed_at = '')"
  const [, done] = await db.batch([
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?3 WHERE ${still}`).bind(id, seen, note),
    db.prepare(`UPDATE requests SET agreed_at = ?3 WHERE order_id = ?1 AND ${still}`).bind(id, seen, iso()),
  ])
  return done.meta.changes > 0
}

// ---------- Messages ----------

/** Cuts text to fit a Telegram link, where one Hindi letter takes nine characters. */
const fit = (text: string, room: number) => {
  let out = ''
  for (const letter of text) {
    room -= encodeURIComponent(letter).length
    if (room < 0) return `${out.trimEnd()}...`
    out += letter
  }
  return out
}

export const wishes = (o: Order, c: Custom): [string, string][] =>
  ([
    ['Like', c.like_title],
    ['Size', c.size],
    ['Colours', c.colours],
    ['Needed by', o.needed_by && day(o.needed_by)],
    ['Budget', c.budget],
  ] as [string, string][]).filter(([, v]) => v)

export const ideaMessage = (o: Order, c: Custom, origin: string) =>
  [
    `Hi Lisha, could you make this for me? My request is ${code(o.id)}.`,
    '',
    `${MAKES[c.craft].name}: ${fit(c.idea, 1500)}`,
    ...wishes(o, c).map(([k, v]) => `${k}: ${fit(v.replaceAll('₹', 'Rs '), 300)}`),
    ...(c.photos.length ? ['My photos are on the page below.'] : []),
    '',
    `Name: ${o.name}`,
    `${origin}/o/${o.token}`,
  ].join('\n')

type Reply = { name: string; text: string; sms?: boolean }
/** Replies for a custom order that is not confirmed yet. The first one is what Lisha needs next. */
export const customReplies = (o: Order, c: Custom, title: string, origin: string): Reply[] => {
  const first = o.name.split(' ')[0]
  const page = `${origin}/o/${o.token}`
  const no = { name: 'I cannot make this one', sms: true, text: `Hi ${first}, thank you for sending me your idea (${code(o.id)}). I am sorry, I cannot make this one the way it deserves. If you would like something else, I am happy to hear it.` }
  switch (customStage(c)) {
    case 'price':
      return [
        { name: 'Ask for more details', sms: true, text: `Hi ${first}, thank you for your idea (${code(o.id)})! Before I give you a price: which size and colours would you like, and when do you need it?` },
        no,
      ]
    case 'yes':
      return [
        { name: 'Send the price', sms: true, text: `Hi ${first}, this is Lisha. I can make this for you: ${title}. It is ${money(o.total)}${o.delivery ? ' including delivery' : ''}, ready by ${day(c.ready_by)}. See everything and say yes here: ${page}` },
        no,
      ]
    default:
      return [
        { name: 'Ask for the first payment', text: `Thank you ${first}! To start ${title} I need ${money(c.advance || o.total)}. Please also send me the full delivery address. I will share my UPI details here in this chat, and only here.` },
      ]
  }
}

export const craftFor = (v: string): CustomCraft | '' => (v in CRAFTS || v === 'other' ? (v as CustomCraft) : '')

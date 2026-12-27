import { CRAFTS, day, iso, money } from './lib'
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
export const saveIdea = async (db: D1Database, i: Idea & { craft: CustomCraft }, like: Product | null, account: number | null) => {
  const token = crypto.randomUUID().replaceAll('-', '')
  const mine = '(SELECT id FROM orders WHERE token = ?1)'
  await db.batch([
    db.prepare('INSERT INTO customers (phone, name) VALUES (?, ?) ON CONFLICT (phone) DO NOTHING').bind(i.phone, i.name),
    db
      .prepare(
        `INSERT INTO orders (token, customer_id, name, pincode, needed_by, subtotal, delivery, hold_until, account_id)
         VALUES (?1, (SELECT id FROM customers WHERE phone = ?2), ?3, '', ?4, 0, 0, ?5, ?6)`,
      )
      .bind(token, i.phone, i.name, i.needed_by, iso(), account),
    db.prepare(`INSERT INTO order_items (order_id, title, image, price, qty) VALUES (${mine}, ?2, ?3, 0, 1)`).bind(token, MAKES[i.craft].title, like?.image ?? ''),
    db
      .prepare(`INSERT INTO requests (order_id, craft, idea, like_id, like_title, size, colours, budget) VALUES (${mine}, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`)
      .bind(token, i.craft, i.idea, like?.id ?? null, like?.title ?? '', i.size, i.colours, i.budget),
  ])
  return token
}

/** Stores as many of the buyer's pictures as there is room for. `all` is false when any of them could not be kept. */
export const storePictures = async (env: Bindings, large: File[], little: File[], room: number) => {
  const good = (f: File) => f.size < 4_000_000 && looksLikePhoto(f)
  const saved = await Promise.all(
    large.slice(0, room).map(async (f, i) => (isPhoto(f, little[i]) && (await good(f)) && (await good(little[i])) ? savePhoto(env, f, little[i]) : null)),
  )
  const photos = saved.filter((src) => src !== null)
  return { photos, all: photos.length === large.length }
}
export const attachPictures = async (db: D1Database, token: string, photos: string[]) => {
  if (!photos.length) return
  const mine = '(SELECT id FROM orders WHERE token = ?1)'
  await db.batch([
    db.prepare(`UPDATE requests SET photos = ?2 WHERE order_id = ${mine}`).bind(token, JSON.stringify(photos)),
    db.prepare(`UPDATE order_items SET image = ?2 WHERE order_id = ${mine}`).bind(token, photos[0]),
  ])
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

export type Offer = { title: string; price: number; delivery: number; advance: number; ready_by: string; includes: string; final: boolean }

/** Sends or changes the offer. A changed offer needs a new yes. */
export const makeOffer = (db: D1Database, id: number, o: Offer) => {
  // The first statement moves the order on, so the others only run while it is still open.
  // Once money is on its way, the price stays as it is.
  const free = "paid = 0 AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = orders.id AND p.status = 'claimed')"
  const open = `EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = 'talking' AND ${free})`
  return db.batch([
    db.prepare(`UPDATE orders SET status = 'talking', subtotal = ?2, delivery = ?3 WHERE id = ?1 AND status IN ('new', 'talking') AND ${free}`).bind(id, o.price, o.delivery),
    db.prepare(`UPDATE order_items SET title = ?2, price = ?3 WHERE order_id = ?1 AND ${open}`).bind(id, o.title, o.price),
    db
      .prepare(`UPDATE requests SET advance = ?2, ready_by = ?3, includes = ?4, quoted_at = ?5, agreed_at = '', counter = 0, final = ?6 WHERE order_id = ?1 AND ${open}`)
      .bind(id, Math.min(o.advance, o.price + o.delivery), o.ready_by, o.includes, new Date().toISOString(), o.final ? 1 : 0),
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?2 WHERE ${open}`).bind(id, `Price given: ${money(o.price + o.delivery)}, ready by ${day(o.ready_by)}`),
  ])
}

/** Says yes to exactly the offer that was on the screen. Returns false when it has changed or ended since. */
export const sayYes = async (db: D1Database, id: number, seen: string, note: string) => {
  const still = "EXISTS (SELECT 1 FROM orders o JOIN requests r ON r.order_id = o.id WHERE o.id = ?1 AND o.status = 'talking' AND r.quoted_at = ?2 AND r.quoted_at != '' AND r.agreed_at = '')"
  const [, done] = await db.batch([
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?3 WHERE ${still}`).bind(id, seen, note),
    db.prepare(`UPDATE requests SET agreed_at = ?3, counter = 0 WHERE order_id = ?1 AND ${still}`).bind(id, seen, iso()),
  ])
  return done.meta.changes > 0
}

/** The buyer names their own price, once for each offer that is not final. It is for everything, delivery included. */
export const suggestPrice = async (db: D1Database, id: number, seen: string, price: number, note: string) => {
  const still = `EXISTS (SELECT 1 FROM orders o JOIN requests r ON r.order_id = o.id WHERE o.id = ?1 AND o.status = 'talking' AND o.total > ?3 AND o.delivery < ?3
    AND r.quoted_at = ?2 AND r.quoted_at != '' AND r.agreed_at = '' AND r.counter = 0 AND r.final = 0)`
  const [, done] = await db.batch([
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?4 WHERE ${still}`).bind(id, seen, price, `The buyer suggested ${money(price)}${note && `: ${note}`}`),
    db.prepare(`UPDATE requests SET counter = ?3, counter_note = ?4 WHERE order_id = ?1 AND ${still}`).bind(id, seen, price, note),
  ])
  return done.meta.changes > 0
}

/** Lisha takes the buyer's price, or keeps her own as the last one. */
export const answerPrice = async (db: D1Database, o: Order, c: Custom, take: boolean) => {
  const still = "EXISTS (SELECT 1 FROM orders o JOIN requests r ON r.order_id = o.id WHERE o.id = ?1 AND o.status = 'talking' AND r.quoted_at = ?2 AND r.counter = ?3 AND r.counter > 0 AND r.agreed_at = '')"
  const mine = [o.id, c.quoted_at, c.counter]
  const batch = take
    ? [
        db.prepare(`UPDATE order_items SET price = ?4 WHERE order_id = ?1 AND ${still}`).bind(...mine, c.counter - o.delivery),
        db.prepare(`UPDATE orders SET subtotal = ?4 WHERE id = ?1 AND ${still}`).bind(...mine, c.counter - o.delivery),
        db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?4 WHERE ${still}`).bind(...mine, `You agreed to ${money(c.counter)}`),
        // The first payment shrinks with the price. Naming a price that Lisha takes counts as a yes.
        db.prepare(`UPDATE requests SET advance = ?4, agreed_at = ?5, counter = 0 WHERE order_id = ?1 AND ${still}`).bind(...mine, Math.min(c.counter, Math.ceil((c.advance * c.counter) / o.total)), iso()),
      ]
    : [
        db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?4 WHERE ${still}`).bind(...mine, `You kept your price of ${money(o.total)}`),
        db.prepare(`UPDATE requests SET counter = 0, final = 1, quoted_at = ?4 WHERE order_id = ?1 AND ${still}`).bind(...mine, new Date().toISOString()),
      ]
  return (await db.batch(batch)).at(-1)!.meta.changes > 0
}

export const wishes = (o: Order, c: Custom): [string, string][] =>
  ([
    ['Like', c.like_title],
    ['Size', c.size],
    ['Colours', c.colours],
    ['Needed by', o.needed_by && day(o.needed_by)],
    ['Budget', c.budget],
  ] as [string, string][]).filter(([, v]) => v)

export const craftFor = (v: string): CustomCraft | '' => (v in CRAFTS || v === 'other' ? (v as CustomCraft) : '')

// ---------- Drafts ----------

export const MAX_DRAFTS = 10
export type Draft = { id: number; idea: Idea; like_slug: string; photos: string[]; updated_at: string }
type DraftRow = Omit<Draft, 'idea' | 'photos'> & { idea: string; photos: string }
const readDraft = (d: DraftRow): Draft => ({ ...d, idea: JSON.parse(d.idea), photos: JSON.parse(d.photos) })

export const listDrafts = async (db: D1Database, account: number) =>
  (await db.prepare('SELECT * FROM drafts WHERE account_id = ? ORDER BY updated_at DESC').bind(account).all<DraftRow>()).results.map(readDraft)
export const getDraft = async (db: D1Database, account: number | undefined, id: number) => {
  const d = account && id ? await db.prepare('SELECT * FROM drafts WHERE id = ? AND account_id = ?').bind(id, account).first<DraftRow>() : null
  return d && readDraft(d)
}
/** Returns false when this person already has as many drafts as fit. */
export const saveDraft = async (db: D1Database, account: number, id: number, d: Omit<Draft, 'id' | 'updated_at'>) => {
  const values = [JSON.stringify(d.idea), d.like_slug, JSON.stringify(d.photos), iso()]
  const { meta } = id
    ? await db.prepare('UPDATE drafts SET idea = ?, like_slug = ?, photos = ?, updated_at = ? WHERE id = ? AND account_id = ?').bind(...values, id, account).run()
    : await db.prepare('INSERT INTO drafts (idea, like_slug, photos, updated_at, account_id) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM drafts WHERE account_id = ?5) < ?6').bind(...values, account, MAX_DRAFTS).run()
  return meta.changes > 0
}
import { iso } from './lib'
import type { Custom, Order, OrderItem, Product, Settings, Status } from './lib'

type BagItem = { id: number; choice: string; qty: number }
/** `max` is how many this line could grow to, counting other lines of the same piece. */
type BagLine = BagItem & { p: Product; image: string; ok: boolean; max: number }
export type Bag = { lines: BagLine[]; subtotal: number; delivery: number; total: number; days: number }

export const readBag = (json: string): BagItem[] => {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return []
  }
  if (!Array.isArray(raw)) return []
  return raw.slice(0, 20).flatMap((i) => {
    const id = Number(i?.id)
    const qty = Math.floor(Number(i?.qty))
    return Number.isSafeInteger(id) && qty >= 1 ? [{ id, qty: Math.min(qty, 10), choice: String(i?.choice ?? '').slice(0, 60) }] : []
  })
}

export const choices = (p: Product) => p.option_values.split(',').map((v) => v.trim()).filter(Boolean)
/** With exactly one photo per choice, in the same order, each choice has its own photo. */
export const photoAt = (options: string[], pics: string[], choice: string) => (options.length === pics.length ? Math.max(0, options.indexOf(choice)) : 0)
export const daysFor = (p: Product, s: Settings) => p.days + (p.kind === 'made' ? s.extra_days : 0)
export const deliveryFor = (s: Settings, subtotal: number) => (s.free_above > 0 && subtotal >= s.free_above ? 0 : s.delivery)

/** Looks up live prices and stock. The browser only ever sends ids and quantities. */
export const priceBag = async (db: D1Database, s: Settings, items: BagItem[]): Promise<Bag> => {
  const { results } = await db
    .prepare(
      `SELECT s.*, (SELECT json_group_array(src) FROM (SELECT src FROM product_images WHERE product_id = s.id ORDER BY sort, id)) AS pics
       FROM shelf s WHERE live = 1 AND id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(items.map((i) => i.id)))
    .all<Product & { pics: string }>()
  const left = new Map(results.map((p) => [p.id, p.available]))
  const lines = items.flatMap((i) => {
    const p = results.find((r) => r.id === i.id)
    if (!p) return []
    const spare = Math.max(0, left.get(p.id)!)
    const qty = Math.min(i.qty, spare)
    left.set(p.id, spare - qty)
    const options = choices(p)
    const pics: string[] = JSON.parse(p.pics)
    const choice = options.includes(i.choice) ? i.choice : options[0] ?? ''
    return [{ ...i, choice, image: pics[photoAt(options, pics, choice)] ?? '', qty: qty || i.qty, p, ok: qty > 0, max: 0 }]
  })
  for (const l of lines) l.max = Math.min(10, l.qty + left.get(l.id)!)
  const good = lines.filter((l) => l.ok)
  const subtotal = good.reduce((sum, l) => sum + l.p.price * l.qty, 0)
  const delivery = good.length ? deliveryFor(s, subtotal) : 0
  return { lines, subtotal, delivery, total: subtotal + delivery, days: Math.max(0, ...good.map((l) => daysFor(l.p, s))) }
}

export type Buyer = { name: string; phone: string; address: string; pincode: string; needed_by: string; gift: boolean; gift_note: string; message: string }

/**
 * Saves an order and holds its pieces, or returns null when someone else got there first.
 * All three inserts run in one transaction and share the same stock check.
 */
export const placeOrder = async (db: D1Database, s: Settings, bag: Bag, b: Buyer, account: number | null): Promise<string | null> => {
  const token = crypto.randomUUID().replaceAll('-', '')
  const items = JSON.stringify(bag.lines.filter((l) => l.ok).map((l) => ({ id: l.p.id, qty: l.qty, choice: l.choice, image: l.image })))
  const inStock = `NOT EXISTS (
    SELECT 1 FROM json_each(?1) j JOIN shelf s ON s.id = j.value ->> 'id'
    GROUP BY s.id HAVING SUM(j.value ->> 'qty') > s.available)`
  const [, order] = await db.batch([
    db
      .prepare(`INSERT INTO customers (phone, name) SELECT ?2, ?3 WHERE ${inStock} ON CONFLICT (phone) DO NOTHING`)
      .bind(items, b.phone, b.name),
    db
      .prepare(
        `INSERT INTO orders (token, customer_id, name, pincode, needed_by, gift, gift_note, message, subtotal, delivery, hold_until, address, account_id)
         SELECT ?2, (SELECT id FROM customers WHERE phone = ?3), ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14 WHERE ${inStock}`,
      )
      .bind(items, token, b.phone, b.name, b.pincode, b.needed_by, b.gift ? 1 : 0, b.gift ? b.gift_note : '', b.message, bag.subtotal, bag.delivery, holdUntil(s.hold_hours), b.address, account),
    db
      .prepare(
        `INSERT INTO order_items (order_id, product_id, title, choice, image, price, qty)
         SELECT o.id, s.id, s.title, j.value ->> 'choice', j.value ->> 'image', s.price, j.value ->> 'qty'
         FROM json_each(?1) j JOIN shelf s ON s.id = j.value ->> 'id' JOIN orders o ON o.token = ?2`,
      )
      .bind(items, token),
  ])
  return order.meta.changes ? token : null
}
export const holdUntil = (hours: number) => iso(Date.now() + hours * 3_600_000)
/** Once a buyer says they have paid, only Lisha can let the pieces go. */
export const UNTIL_CHECKED = '9999-12-31T00:00:00Z'

/** An order with what decides its next step: the payment waiting for a check, and where news goes. */
export const ORDER = `o.*, COALESCE(NULLIF(o.chat, ''), (SELECT a.chat FROM accounts a WHERE a.id = o.account_id), '') AS reach,
  (SELECT p.ref FROM payments p WHERE p.order_id = o.id AND p.status = 'claimed') AS claim,
  (SELECT COUNT(*) FROM payments p WHERE p.order_id = o.id AND p.status = 'missing') AS missing`

/** `custom` is null for orders from the bag. */
export type FullOrder = { order: Order; items: OrderItem[]; custom: Custom | null }
export const getOrder = async (db: D1Database, by: 'id' | 'token', value: string | number): Promise<FullOrder | null> => {
  const [orders, items, requests] = await db.batch([
    db.prepare(`SELECT ${ORDER} FROM orders o WHERE o.${by} = ?`).bind(value),
    db.prepare(`SELECT i.*, p.kind, p.days FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = (SELECT id FROM orders WHERE ${by} = ?) ORDER BY i.id`).bind(value),
    db.prepare(`SELECT r.*, p.slug AS like_slug FROM requests r LEFT JOIN products p ON p.id = r.like_id AND p.live = 1 WHERE r.order_id = (SELECT id FROM orders WHERE ${by} = ?)`).bind(value),
  ])
  const order = orders.results[0] as Order | undefined
  const custom = requests.results[0] as (Omit<Custom, 'photos'> & { photos: string }) | undefined
  return order ? { order, items: items.results as OrderItem[], custom: custom ? { ...custom, photos: JSON.parse(custom.photos) } : null } : null
}

/** One line in a list of orders. `custom` is null for orders from the bag. */
export type Row = Order & Pick<Custom, 'quoted_at' | 'agreed_at' | 'counter' | 'advance'> & { phone: string; what: string; image: string; custom: number | null }
export const listOrders = async (db: D1Database, where: string, ...bind: (string | number)[]) =>
  (
    await db
      .prepare(
        `SELECT ${ORDER}, k.phone, r.order_id AS custom, r.quoted_at, r.agreed_at, r.counter, r.advance,
           (SELECT group_concat(i.title, ', ') FROM order_items i WHERE i.order_id = o.id) AS what,
           COALESCE((SELECT i.image FROM order_items i WHERE i.order_id = o.id AND i.image != '' LIMIT 1), '') AS image
         FROM orders o JOIN customers k ON k.id = o.customer_id LEFT JOIN requests r ON r.order_id = o.id WHERE ${where} LIMIT 200`,
      )
      .bind(...bind)
      .all<Row>()
  ).results
export const rowStep = (o: Row) => stepOf(o, o.custom ? o : null)

/** Whether pieces are set aside for an order. Pieces made after the order have nothing to hold. */
export const holdState = ({ order: o, items }: FullOrder) => {
  if (!open(o.status) || !items.some((i) => i.kind && i.kind !== 'made')) return 'none'
  return o.hold_until > iso() ? 'live' : 'ended'
}
/** Holds the pieces again after the hold ended. Returns false when someone else has them now. */
export const holdAgain = async (db: D1Database, id: number, hours: number) => {
  const { meta } = await db
    .prepare(
      `UPDATE orders SET hold_until = ?2 WHERE id = ?1 AND status IN ('new', 'talking') AND hold_until <= ?3 AND NOT EXISTS (
         SELECT 1 FROM order_items i JOIN shelf s ON s.id = i.product_id WHERE i.order_id = ?1 GROUP BY s.id HAVING SUM(i.qty) > s.available)`,
    )
    .bind(id, holdUntil(hours), iso())
    .run()
  return meta.changes > 0
}

// ---------- Where an order stands ----------

/** Not confirmed yet. */
export const open = (status: Status) => status === 'new' || status === 'talking'

/** The next thing that has to happen, and what Lisha sees it called. */
export const STEPS = {
  price: 'Needs your price',
  counter: 'They suggest a price',
  yes: 'Waiting for their yes',
  pay: 'Waiting for payment',
  short: 'Part of the money is missing',
  stuck: 'Paid, but not enough pieces left',
  check: 'Check this payment',
  confirmed: 'Confirmed',
  making: 'Making and packing',
  rest: 'Waiting for the rest',
  sent: 'On its way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}
export type Step = keyof typeof STEPS

type Standing = Pick<Order, 'status' | 'claim' | 'paid' | 'total' | 'rest_at'>
type Offered = Pick<Custom, 'quoted_at' | 'agreed_at' | 'counter' | 'advance'>
export const stepOf = (o: Standing, c: Offered | null): Step => {
  if (o.claim !== null) return 'check'
  if (o.status === 'new' || o.status === 'talking') {
    if (c && !c.agreed_at) return !c.quoted_at ? 'price' : c.counter ? 'counter' : 'yes'
    return !o.paid ? 'pay' : dueNow(o, c) ? 'short' : 'stuck'
  }
  if ((o.status === 'confirmed' || o.status === 'making') && o.rest_at && o.paid < o.total) return 'rest'
  return o.status
}
/** Steps in which the buyer has something to pay. */
export const PAYING: Step[] = ['pay', 'short', 'rest']

/** What confirms the order: all of it, or the first payment of a custom piece. */
const firstPayment = (o: Standing, c: Offered | null) => (c ? Math.min(c.advance || o.total, o.total) : o.total)
export const dueNow = (o: Standing, c: Offered | null) => Math.max(0, (open(o.status) ? firstPayment(o, c) : o.total) - o.paid)
/** Money that has to go back to the buyer. */
export const owed = (o: Pick<Order, 'status' | 'paid' | 'refunded'>) => (o.status === 'cancelled' ? Math.max(0, o.paid - o.refunded) : 0)

/** The road every confirmed order takes. `next` is the button that leads on from there. */
export const STAGES: { status: Status; buyer: string; next?: string }[] = [
  { status: 'confirmed', buyer: 'Paid and confirmed', next: 'Start making or packing' },
  { status: 'making', buyer: 'On my table' },
  { status: 'sent', buyer: 'On its way', next: 'Mark as delivered' },
  { status: 'delivered', buyer: 'Delivered' },
]
export const stageIndex = (status: Status) => STAGES.findIndex((x) => x.status === status)

/** Where an order can go from here. */
export const moves = (status: Status): Status[] =>
  status === 'delivered' || status === 'cancelled' ? [] : [open(status) ? 'confirmed' : STAGES[stageIndex(status) + 1].status, 'cancelled']

/** From confirmation on, an order's pieces are out of stock. The same rule in SQL and in code. */
export const SOLD = "status IN ('confirmed', 'making', 'sent', 'delivered')"
const sold = (status: Status) => stageIndex(status) >= 0

/** Moves an order on, taking its pieces out of stock on confirmation and putting them back on cancellation. */
export const setStatus = async (db: D1Database, o: Pick<Order, 'id' | 'status'>, to: Status): Promise<'moved' | 'moved_already' | 'stock'> => {
  // Every statement checks the old status, so two taps at once move the order only once. The order itself moves last.
  const still = 'EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = ?2)'
  const batch = [
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?3 WHERE ${still}`).bind(o.id, o.status, to === 'cancelled' ? 'Cancelled' : `Moved to: ${STEPS[to as Step]}`),
    db.prepare('UPDATE orders SET status = ?3 WHERE id = ?1 AND status = ?2').bind(o.id, o.status, to),
  ]
  if (sold(to) !== sold(o.status))
    batch.unshift(
      db
        .prepare(
          `UPDATE products SET stock = stock ${sold(to) ? '-' : '+'} (SELECT SUM(qty) FROM order_items WHERE order_id = ?1 AND product_id = products.id)
           WHERE kind != 'made' AND id IN (SELECT product_id FROM order_items WHERE order_id = ?1) AND ${still}`,
        )
        .bind(o.id, o.status),
    )
  try {
    return (await db.batch(batch)).at(-1)!.meta.changes ? 'moved' : 'moved_already'
  } catch (e) {
    // products.stock may not go below zero.
    if (String(e).includes('CHECK constraint')) return 'stock'
    throw e
  }
}
export const addEvent = (db: D1Database, id: number, text: string) => db.prepare('INSERT INTO order_events (order_id, text) VALUES (?, ?)').bind(id, text)

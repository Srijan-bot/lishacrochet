import { code, day, iso, money, plural } from './lib'
import type { Bindings, Custom, Order, OrderItem, Product, Settings, Status } from './lib'
import { MAKES, ideaMessage } from './requests'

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

export type Buyer = { name: string; phone: string; pincode: string; needed_by: string; gift: boolean; gift_note: string; message: string }

/**
 * Saves an order and holds its pieces, or returns null when someone else got there first.
 * All three inserts run in one transaction and share the same stock check.
 */
export const placeOrder = async (db: D1Database, s: Settings, bag: Bag, b: Buyer): Promise<string | null> => {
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
        `INSERT INTO orders (token, customer_id, name, pincode, needed_by, gift, gift_note, message, subtotal, delivery, hold_until)
         SELECT ?2, (SELECT id FROM customers WHERE phone = ?3), ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 WHERE ${inStock}`,
      )
      .bind(items, token, b.phone, b.name, b.pincode, b.needed_by, b.gift ? 1 : 0, b.gift ? b.gift_note : '', b.message, bag.subtotal, bag.delivery, holdUntil(s.hold_hours)),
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
/** How long pieces stay held once the buyer's message has arrived. */
export const TALKING_HOURS = 48
export const holdUntil = (hours: number) => iso(Date.now() + hours * 3_600_000)

/** `custom` is null for orders from the bag. */
type FullOrder = { order: Order; items: OrderItem[]; custom: Custom | null }
export const getOrder = async (db: D1Database, by: 'id' | 'token', value: string): Promise<FullOrder | null> => {
  const [orders, items, requests] = await db.batch([
    db.prepare(`SELECT * FROM orders WHERE ${by} = ?`).bind(value),
    db.prepare(`SELECT i.*, p.kind FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = (SELECT id FROM orders WHERE ${by} = ?) ORDER BY i.id`).bind(value),
    db.prepare(`SELECT r.*, p.slug AS like_slug FROM requests r LEFT JOIN products p ON p.id = r.like_id AND p.live = 1 WHERE r.order_id = (SELECT id FROM orders WHERE ${by} = ?)`).bind(value),
  ])
  const order = orders.results[0] as Order | undefined
  const custom = requests.results[0] as (Omit<Custom, 'photos'> & { photos: string }) | undefined
  return order ? { order, items: items.results as OrderItem[], custom: custom ? { ...custom, photos: JSON.parse(custom.photos) } : null } : null
}

/** Whether pieces are set aside for an order. Pieces made after the order have nothing to hold. */
export const holdState = ({ order: o, items }: FullOrder) => {
  if ((o.status !== 'new' && o.status !== 'talking') || !items.some((i) => i.kind && i.kind !== 'made')) return 'none'
  return o.hold_until > iso() ? 'live' : 'ended'
}

/** What the buyer sends. Plain ASCII where possible: each ₹ costs nine characters of a link's 4,000. */
export const buyerMessage = ({ order: o, items, custom }: FullOrder, origin: string) => {
  if (custom) return ideaMessage(o, custom, origin)
  const rs = (n: number) => `Rs ${n.toLocaleString('en-IN')}`
  const shown = items.slice(0, 10).map((i) => `${i.qty} x ${i.title.slice(0, 60)}${i.choice && ` (${i.choice})`} - ${rs(i.price * i.qty)}`)
  if (items.length > 10) shown.push(`and ${items.length - 10} more`)
  return [
    `Hi Lisha, this is my order ${code(o.id)}.`,
    '',
    ...shown,
    `Delivery: ${o.delivery ? rs(o.delivery) : 'free'}`,
    `Total: ${rs(o.total)}`,
    '',
    `Name: ${o.name}`,
    `PIN code: ${o.pincode}`,
    ...(o.needed_by ? [`Needed by: ${day(o.needed_by)}`] : []),
    ...(o.gift ? ['This is a gift.'] : []),
    '',
    `${origin}/o/${o.token}`,
  ].join('\n')
}

export const STAGES: { status: Status; admin: string; buyer: string; next?: string }[] = [
  { status: 'new', admin: 'Waiting for their message', buyer: 'Order saved', next: 'Their message arrived' },
  { status: 'talking', admin: 'To confirm', buyer: 'Lisha has your order', next: 'Confirm this order' },
  { status: 'confirmed', admin: 'Confirmed', buyer: 'Confirmed', next: 'Start making or packing' },
  { status: 'making', admin: 'Making and packing', buyer: 'On my table', next: 'Mark as sent' },
  { status: 'sent', admin: 'On its way', buyer: 'On its way', next: 'Mark as delivered' },
  { status: 'delivered', admin: 'Delivered', buyer: 'Delivered' },
]
export const stageIndex = (status: Status) => STAGES.findIndex((x) => x.status === status)
export const statusName = (status: Status) => STAGES[stageIndex(status)]?.admin ?? 'Cancelled'

/** Where an order can go from here: the next stage first, then cancelling. */
export const moves = (status: Status): Status[] =>
  status === 'delivered' || status === 'cancelled' ? [] : [STAGES[stageIndex(status) + 1].status, 'cancelled']

/** From confirmation on, an order's pieces are out of stock. The same rule in SQL and in code. */
export const SOLD = "status IN ('confirmed', 'making', 'sent', 'delivered')"
const sold = (status: Status) => stageIndex(status) >= stageIndex('confirmed') // 'cancelled' is -1

/** Moves an order on, taking its pieces out of stock on confirmation and putting them back on cancellation. */
export const setStatus = async (db: D1Database, o: Order, to: Status): Promise<'moved' | 'moved_already' | 'stock'> => {
  // Every statement checks the old status, so two taps at once move the order only once. The order itself moves last.
  const still = 'EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND status = ?2)'
  const batch = [
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?3 WHERE ${still}`).bind(o.id, o.status, to === 'cancelled' ? 'Cancelled' : `Moved to: ${statusName(to)}`),
    db.prepare('UPDATE orders SET status = ?3, hold_until = ?4 WHERE id = ?1 AND status = ?2').bind(o.id, o.status, to, to === 'talking' ? holdUntil(TALKING_HOURS) : o.hold_until),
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

/** Messages Lisha can copy into the chat. */
export const replies = ({ order: o, items }: Pick<FullOrder, 'order' | 'items'>, origin: string) => {
  const first = o.name.split(' ')[0]
  const due = o.total - o.paid
  const what = items.length === 1 ? items[0].title : plural(items.length, 'piece')
  return ([
    ['Confirm and ask for payment', `Hi ${first}, your order ${code(o.id)} is confirmed: ${what}. The total is ${money(o.total)} including delivery. Please send me the full delivery address. I will share my UPI details here in this chat, and only here.`],
    ['Payment received', `Thank you ${first}, I have received your payment for ${code(o.id)}. I will send you a photo before it leaves. You can follow it here: ${origin}/o/${o.token}`],
    ['Ready to send', `${first}, your ${what} is ready and packed.${due > 0 ? ` The balance is ${money(due)}.` : ''}`],
    ['On its way', `${first}, ${code(o.id)} is on its way.${o.tracking ? ` Tracking: ${o.tracking}` : ''}`],
  ] as const).map(([name, text]) => ({ name, text }))
}

// ---------- Optional alerts to Lisha ----------

const bot = (env: Bindings, method: string, body: object) =>
  fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

export const alertLisha = async (env: Bindings, s: Settings, token: string, phone: string, origin: string) => {
  if (!env.TELEGRAM_BOT_TOKEN || !s.bot_chat) return
  const { order: o, items, custom } = (await getOrder(env.DB, 'token', token))!
  const news = !custom
    ? [`New order ${code(o.id)}, ${money(o.total)}`, ...items.map((i) => `${i.qty} x ${i.title}${i.choice && ` (${i.choice})`}`)]
    : custom.agreed_at
      ? [`${o.name} said yes to ${code(o.id)}, ${items[0].title}, ${money(o.total)}`]
      : [`New custom request ${code(o.id)}, ${MAKES[custom.craft].name}`, custom.idea.slice(0, 600)]
  const text = [...news, `${o.name}, ${phone}`, 'If their message does not arrive, call them.', `${origin}/admin/orders/${o.id}`].join('\n')
  const res = await bot(env, 'sendMessage', { chat_id: s.bot_chat, text })
  if (!res.ok) console.error('Telegram alert failed', res.status, await res.text())
}

/** Finds the chat in which Lisha sent the bot her private word. */
export const findChat = async (env: Bindings, word: string) => {
  const res = await bot(env, 'getUpdates', { allowed_updates: ['message'] })
  if (!res.ok) return null
  const { result } = await res.json<{ result: { message?: { text?: string; chat: { id: number } } }[] }>()
  const hit = result.findLast((u) => u.message?.text?.trim() === word)
  return hit ? String(hit.message!.chat.id) : null
}

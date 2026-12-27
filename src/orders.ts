import { code, day, iso, money, plural } from './lib'
import type { Bindings, Order, OrderItem, Product, Settings, Status } from './lib'

export type BagItem = { id: number; choice: string; qty: number }
export type BagLine = BagItem & { p: Product; ok: boolean }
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
export const daysFor = (p: Product, s: Settings) => p.days + (p.kind === 'made' ? Number(s.extra_days) : 0)

/** Looks up live prices and stock. The browser only ever sends ids and quantities. */
export const priceBag = async (db: D1Database, s: Settings, items: BagItem[]): Promise<Bag> => {
  const { results } = await db
    .prepare('SELECT * FROM shelf WHERE live = 1 AND id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(items.map((i) => i.id)))
    .all<Product>()
  const left = new Map(results.map((p) => [p.id, p.available]))
  const lines = items.flatMap((i) => {
    const p = results.find((r) => r.id === i.id)
    if (!p) return []
    const spare = Math.max(0, left.get(p.id)!)
    const qty = Math.min(i.qty, spare)
    left.set(p.id, spare - qty)
    const options = choices(p)
    return [{ ...i, choice: options.length ? (options.includes(i.choice) ? i.choice : options[0]) : '', qty: qty || i.qty, p, ok: qty > 0 }]
  })
  const good = lines.filter((l) => l.ok)
  const subtotal = good.reduce((sum, l) => sum + l.p.price * l.qty, 0)
  const free = Number(s.free_above)
  const delivery = !good.length || (free > 0 && subtotal >= free) ? 0 : Number(s.delivery)
  return { lines, subtotal, delivery, total: subtotal + delivery, days: Math.max(0, ...good.map((l) => daysFor(l.p, s))) }
}

export type Buyer = { name: string; phone: string; pincode: string; needed_by: string; gift: boolean; gift_note: string; message: string }

/**
 * Saves an order and holds its pieces, or returns null when someone else got there first.
 * All three inserts run in one transaction and share the same stock check.
 */
export const placeOrder = async (db: D1Database, s: Settings, bag: Bag, b: Buyer): Promise<string | null> => {
  const token = crypto.randomUUID().replaceAll('-', '')
  const items = JSON.stringify(bag.lines.filter((l) => l.ok).map((l) => ({ id: l.p.id, qty: l.qty, choice: l.choice })))
  const inStock = `NOT EXISTS (
    SELECT 1 FROM json_each(?1) j JOIN shelf s ON s.id = j.value ->> 'id'
    GROUP BY s.id HAVING SUM(j.value ->> 'qty') > s.available)`
  const [, order] = await db.batch([
    db
      .prepare(`INSERT INTO customers (phone, name, pincode) SELECT ?2, ?3, ?4 WHERE ${inStock} ON CONFLICT (phone) DO NOTHING`)
      .bind(items, b.phone, b.name, b.pincode),
    db
      .prepare(
        `INSERT INTO orders (token, customer_id, name, pincode, needed_by, gift, gift_note, message, subtotal, delivery, hold_until)
         SELECT ?2, (SELECT id FROM customers WHERE phone = ?3), ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 WHERE ${inStock}`,
      )
      .bind(items, token, b.phone, b.name, b.pincode, b.needed_by, b.gift ? 1 : 0, b.gift ? b.gift_note : '', b.message, bag.subtotal, bag.delivery, holdFor(s)),
    db
      .prepare(
        `INSERT INTO order_items (order_id, product_id, title, choice, image, price, qty)
         SELECT o.id, s.id, s.title, j.value ->> 'choice', s.image, s.price, j.value ->> 'qty'
         FROM json_each(?1) j JOIN shelf s ON s.id = j.value ->> 'id' JOIN orders o ON o.token = ?2`,
      )
      .bind(items, token),
  ])
  return order.meta.changes ? token : null
}
export const holdFor = (s: Settings, hours = Number(s.hold_hours)) => iso(Date.now() + hours * 3_600_000)

export type FullOrder = { order: Order; items: OrderItem[] }
export const getOrder = async (db: D1Database, by: 'id' | 'token', value: string): Promise<FullOrder | null> => {
  const order = await db.prepare(`SELECT * FROM orders WHERE ${by} = ?`).bind(value).first<Order>()
  if (!order) return null
  const { results } = await db.prepare('SELECT i.*, p.kind FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = ? ORDER BY i.id').bind(order.id).all<OrderItem>()
  return { order, items: results }
}

/** True while pieces are set aside for an order. Pieces made after the order have nothing to hold. */
export const holds = ({ order: o, items }: FullOrder) =>
  (o.status === 'new' || o.status === 'talking') && items.some((i) => i.kind && i.kind !== 'made')

/** What the buyer sends. Plain ASCII where possible: each ₹ costs nine characters of a link's 4,000. */
export const buyerMessage = ({ order: o, items }: FullOrder, origin: string) => {
  const rs = (n: number) => `Rs ${n.toLocaleString('en-IN')}`
  const shown = items.slice(0, 10).map((i) => `${i.qty} x ${i.title.slice(0, 60)}${i.choice && ` (${i.choice})`} - ${rs(i.price * i.qty)}`)
  if (items.length > 10) shown.push(`and ${items.length - 10} more`)
  return [
    `Hi Lisha, this is my order ${code(o.id)}.`,
    '',
    ...shown,
    `Delivery: ${o.delivery ? rs(o.delivery) : 'free'}`,
    `Total: ${rs(o.subtotal + o.delivery)}`,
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

/** Moves an order on, taking its pieces out of stock on confirmation and putting them back on cancellation. */
export const setStatus = async (db: D1Database, s: Settings, o: Order, to: Status) => {
  const takes = stageIndex(to) >= stageIndex('confirmed') && !o.stock_taken
  const returns = to === 'cancelled' && !!o.stock_taken
  const batch: D1PreparedStatement[] = []
  if (takes || returns)
    batch.push(
      db
        .prepare(
          `UPDATE products SET stock = stock ${takes ? '-' : '+'} (SELECT SUM(qty) FROM order_items WHERE order_id = ?1 AND product_id = products.id)
           WHERE kind != 'made' AND id IN (SELECT product_id FROM order_items WHERE order_id = ?1)
             AND EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND stock_taken = ?2)`,
        )
        .bind(o.id, takes ? 0 : 1),
    )
  batch.push(
    db
      .prepare('UPDATE orders SET status = ?, stock_taken = ?, hold_until = ? WHERE id = ? AND status = ?')
      .bind(to, takes ? 1 : returns ? 0 : o.stock_taken, to === 'talking' ? holdFor(s, 48) : o.hold_until, o.id, o.status),
    db.prepare('INSERT INTO order_events (order_id, text) VALUES (?, ?)').bind(o.id, to === 'cancelled' ? 'Cancelled' : `Moved to: ${statusName(to)}`),
  )
  await db.batch(batch)
}

/** Messages Lisha can copy into the chat. */
export const replies = ({ order: o, items }: FullOrder, s: Settings, origin: string) => {
  const first = o.name.split(' ')[0]
  const due = o.subtotal + o.delivery - o.paid
  const what = items.length === 1 ? items[0].title : plural(items.length, 'piece')
  return [
    ['Confirm and ask for payment', `Hi ${first}, your order ${code(o.id)} is confirmed: ${what}. The total is ${money(s, o.subtotal + o.delivery)} including delivery. Please send me the full delivery address. I will share my UPI details here in this chat, and only here.`],
    ['Payment received', `Thank you ${first}, I have received your payment for ${code(o.id)}. I will send you a photo before it leaves. You can follow it here: ${origin}/o/${o.token}`],
    ['Ready to send', `${first}, your ${what} is ready and packed.${due > 0 ? ` The balance is ${money(s, due)}.` : ''}`],
    ['On its way', `${first}, ${code(o.id)} is on its way.${o.tracking ? ` Tracking: ${o.tracking}` : ''}`],
  ]
}

// ---------- Optional alerts to Lisha ----------

const bot = (env: Bindings, method: string, body: object) =>
  fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

export const alertLisha = async (env: Bindings, s: Settings, full: FullOrder, phone: string, origin: string) => {
  if (!env.TELEGRAM_BOT_TOKEN || !s.bot_chat) return
  const { order: o, items } = full
  const text = [
    `New order ${code(o.id)}, ${money(s, o.subtotal + o.delivery)}`,
    ...items.map((i) => `${i.qty} x ${i.title}${i.choice && ` (${i.choice})`}`),
    `${o.name}, ${phone}`,
    'If their message does not arrive, call them.',
    `${origin}/admin/orders/${o.id}`,
  ].join('\n')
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

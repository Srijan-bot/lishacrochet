import { iso, money } from './lib'
import type { Order, Settings } from './lib'
import { UNTIL_CHECKED, addEvent, holdUntil } from './orders'

// Buyers pay Lisha's own UPI id. No bank tells this shop about it, so a buyer's "I have paid" is only a claim:
// it holds the pieces, and Lisha confirms the order after she has seen the money in her bank app.

export const upiLink = (s: Settings, o: Pick<Order, 'code'>, amount: number) =>
  `upi://pay?${new URLSearchParams({ pa: s.upi_id, pn: s.upi_name || 'Lisha', am: amount.toFixed(2), cu: 'INR', tn: `Order ${o.code}` }).toString().replaceAll('+', '%20').replace('%40', '@')}`

/** The 12 digits in a message that holds nothing else with digits, or ''. Apps show them with or without spaces. */
export const cleanRef = (raw: string) => raw.replace(/[\s-]/g, '').match(/^\D*(\d{12})\D*$/)?.[1] ?? ''

// ---------- What the buyer says, and what Lisha finds ----------

/** After this many payments that Lisha could not find, the buyer has to write to her. */
export const MAX_MISSING = 3

/** Notes that the buyer has paid. It is always kept, even when the hold has ended, because the money may be real. */
export const claimPayment = async (db: D1Database, id: number, ref: string, amount: number): Promise<'claimed' | 'already' | 'used' | 'stop'> => {
  const { results } = await db.prepare('SELECT ref, status FROM payments WHERE order_id = ?').bind(id).all<{ ref: string; status: string }>()
  if (results.some((p) => p.status === 'claimed')) return 'already'
  if (results.filter((p) => p.status === 'missing').length >= MAX_MISSING) return 'stop'
  const mine = "EXISTS (SELECT 1 FROM payments WHERE order_id = ?1 AND ref = ?2 AND status = 'claimed')"
  const [added] = await db.batch([
    db.prepare("INSERT INTO payments (order_id, ref, amount, status) SELECT id, ?2, ?3, 'claimed' FROM orders WHERE id = ?1 AND status != 'cancelled' ON CONFLICT DO NOTHING").bind(id, ref, amount),
    db.prepare(`UPDATE orders SET hold_until = ?3 WHERE id = ?1 AND status IN ('new', 'talking') AND ${mine}`).bind(id, ref, UNTIL_CHECKED),
  ])
  return added.meta.changes ? 'claimed' : 'used'
}

/** Adds money that Lisha saw in her bank. Returns false when the order changed since she opened the page. */
export const receivePayment = async (db: D1Database, o: Order, amount: number) => {
  // Every statement checks what was paid before, so two taps count the money once. The order itself changes last.
  const still = 'EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND paid = ?2)'
  const done = await db.batch([
    o.claim === null
      ? db.prepare(`INSERT INTO payments (order_id, amount, received, status) SELECT ?1, ?3, ?3, 'received' WHERE ${still}`).bind(o.id, o.paid, amount)
      : db.prepare(`UPDATE payments SET status = 'received', received = ?3 WHERE order_id = ?1 AND status = 'claimed' AND ${still}`).bind(o.id, o.paid, amount),
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?3 WHERE ${still}`).bind(o.id, o.paid, `${money(amount)} received${o.claim ? `, reference ${o.claim}` : ''}`),
    // Money is here, so the pieces stay held until Lisha decides, even when part of it is missing.
    db.prepare('UPDATE orders SET paid = paid + ?3, hold_until = ?4 WHERE id = ?1 AND paid = ?2').bind(o.id, o.paid, amount, UNTIL_CHECKED),
  ])
  return done.at(-1)!.meta.changes > 0
}

/** Lisha cannot find the money. The buyer gets one more full hold to sort it out, and after that the pieces are free. */
export const missPayment = async (db: D1Database, o: Order, hours: number) => {
  const before = await db.prepare("SELECT COUNT(*) AS n FROM payments WHERE order_id = ? AND status = 'missing'").bind(o.id).first<number>('n')
  const hold = o.paid > 0 ? UNTIL_CHECKED : before ? iso() : holdUntil(hours)
  const [missed] = await db.batch([
    db.prepare("UPDATE payments SET status = 'missing' WHERE order_id = ? AND status = 'claimed'").bind(o.id),
    db.prepare('UPDATE orders SET hold_until = ? WHERE id = ?').bind(hold, o.id),
    addEvent(db, o.id, `Payment ${o.claim} not found`),
  ])
  return missed.meta.changes > 0
}

export const refundPayment = async (db: D1Database, o: Order, amount: number, ref: string) => {
  const still = 'EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND refunded = ?2)'
  const done = await db.batch([
    db.prepare(`INSERT INTO order_events (order_id, text) SELECT ?1, ?3 WHERE ${still}`).bind(o.id, o.refunded, `${money(amount)} sent back${ref && `, reference ${ref}`}`),
    db.prepare('UPDATE orders SET refunded = refunded + ?3 WHERE id = ?1 AND refunded = ?2').bind(o.id, o.refunded, amount),
  ])
  return done.at(-1)!.meta.changes > 0
}

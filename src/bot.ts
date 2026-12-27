import { Hono } from 'hono'
import { timingSafeEqual } from 'hono/utils/buffer'
import { sha256 } from 'hono/utils/crypto'
import { pairingWord } from './auth'
import { money, saveSettings } from './lib'
import type { App, Bindings, Settings } from './lib'
import { PAYING, dueNow, getOrder, holdState, listOrders, rowStep, stepOf } from './orders'
import type { FullOrder } from './orders'
import { claimPayment, cleanRef, qrPng, upiLink } from './pay'
import { BUYER_STEPS, message } from './words'

// The bot carries news to buyers and alerts to Lisha. Everything also shows on the order page,
// so nothing breaks when Telegram is down or a buyer does not use it.

const call = async <T>(env: Bindings, method: string, body: Record<string, unknown> | FormData): Promise<T | null> => {
  if (!env.TELEGRAM_BOT_TOKEN) return null
  const form = body instanceof FormData
  try {
    const res = await fetch(`${env.TELEGRAM_API ?? 'https://api.telegram.org'}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', body: form ? body : JSON.stringify(body), headers: form ? {} : { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
    })
    const answer = await res.json<{ ok: boolean; result: T; description?: string }>()
    if (answer.ok) return answer.result
    console.error('Telegram refused', method, answer.description)
  } catch (e) {
    // The address holds the token, so only the kind of error goes into the log.
    console.error('Telegram did not answer', method, (e as Error).name)
  }
  return null
}

/** Telegram copies text marked as code with one tap. */
const tappable = (text: string, parts: string[]) =>
  parts.filter((p) => p && text.includes(p)).map((p) => ({ type: 'code', offset: text.indexOf(p), length: p.length }))

const say = async (env: Bindings, chat: string, text: string, codes: string[] = []) =>
  (await call(env, 'sendMessage', { chat_id: chat, text: text.slice(0, 4096), entities: tappable(text, codes), link_preview_options: { is_disabled: true } })) !== null

/** Sends a buyer where their order stands. With something to pay, it comes with a code to scan. */
const sendNews = async (env: Bindings, s: Settings, full: FullOrder, origin: string) => {
  const { order: o, custom } = full
  if (!o.reach) return false
  const text = message(full, s, origin)
  const codes = [o.code, s.upi_id, o.tracking]
  if (s.upi_id && PAYING.includes(stepOf(o, custom)) && holdState(full) !== 'ended' && text.length <= 1024) {
    const form = new FormData()
    form.append('chat_id', o.reach)
    form.append('photo', await qrPng(upiLink(s, o, dueNow(o, custom))), 'pay.png')
    form.append('caption', text)
    form.append('caption_entities', JSON.stringify(tappable(text, codes)))
    if (await call(env, 'sendPhoto', form)) return true
  }
  return say(env, o.reach, text, codes)
}

/** After something the buyer did. They are looking at their order page, so it does not matter if this fails. */
export const news = async (env: Bindings, s: Settings, token: string, origin: string) => {
  const full = await getOrder(env.DB, 'token', token)
  if (full) await sendNews(env, s, full, origin)
}
/** After something Lisha did. When Telegram cannot deliver it, the order says so until she has told them herself. */
export const tell = async (env: Bindings, s: Settings, id: number, origin: string) => {
  const full = (await getOrder(env.DB, 'id', id))!
  const sent = await sendNews(env, s, full, origin)
  await env.DB.prepare('UPDATE orders SET untold = ? WHERE id = ?').bind(sent ? '' : stepOf(full.order, full.custom), id).run()
  return sent
}
/** A photo or a line from Lisha's table. */
export const tellUpdate = async (env: Bindings, id: number, text: string, origin: string) => {
  const { order: o } = (await getOrder(env.DB, 'id', id))!
  if (o.reach) await say(env, o.reach, `Order ${o.code}\n\n${text}\n\n${origin}/o/${o.token}`, [o.code])
}

/** Tells Lisha that a buyer did something. */
export const alertLisha = async (env: Bindings, s: Settings, token: string, what: string, origin: string) => {
  if (!s.bot_chat || !env.TELEGRAM_BOT_TOKEN) return
  const { order: o, items } = (await getOrder(env.DB, 'token', token))!
  await say(env, s.bot_chat, `${what}\n\n${o.code}, ${o.name}\n${items.map((i) => i.title).join(', ')}${o.total ? `\n${money(o.total)}` : ''}\n\n${origin}/admin/orders/${o.id}`)
}

// ---------- Connecting ----------

/** Telegram sends this word with every message, so nobody else can speak for it. */
const hookWord = async (env: Bindings) => (await sha256(`telegram ${env.TELEGRAM_BOT_TOKEN}`))!

export const connectBot = async (env: Bindings, origin: string) => {
  const me = await call<{ username: string }>(env, 'getMe', {})
  if (!me) return false
  const hooked = await call(env, 'setWebhook', { url: `${origin}/bot`, secret_token: await hookWord(env), allowed_updates: ['message'] })
  if (!hooked) return false
  await call(env, 'setMyCommands', { commands: [{ command: 'orders', description: 'See where my orders are' }, { command: 'help', description: 'What this bot can do' }] })
  await saveSettings(env.DB, { bot_name: me.username })
  return true
}

/** Opens the bot with a word already typed, so the buyer only presses START. */
export const startLink = (s: Settings, word: string) => `https://t.me/${s.bot_name}?start=${word}`

// ---------- What people write to the bot ----------

type Message = { chat: { id: number; type: string }; from?: { username?: string }; text?: string; caption?: string }

const followOrder = async (env: Bindings, s: Settings, token: string, chat: string, username: string, origin: string) => {
  // The first one to press START keeps the order's news. A forwarded link must not take it over.
  await env.DB.prepare("UPDATE orders SET chat = ?2 WHERE token = ?1 AND chat = '' AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = orders.account_id AND a.chat != '')").bind(token, chat).run()
  const full = await getOrder(env.DB, 'token', token)
  if (!full) return say(env, chat, 'I cannot find that order. Please open the button on your order page again.')
  if (full.order.reach !== chat) return say(env, chat, 'This order already sends its news to another Telegram account.')
  await env.DB.prepare("UPDATE customers SET telegram = ? WHERE id = ? AND telegram = ''").bind(username, full.order.customer_id).run()
  if (await sendNews(env, s, full, origin)) await env.DB.prepare("UPDATE orders SET untold = '' WHERE id = ?").bind(full.order.id).run()
}

const MINE = "(o.chat = ?1 OR (o.chat = '' AND o.account_id IN (SELECT id FROM accounts WHERE chat = ?1)))"

const takeReference = async (env: Bindings, s: Settings, ref: string, chat: string, origin: string) => {
  const waiting = (await listOrders(env.DB, `${MINE} AND o.status NOT IN ('delivered', 'cancelled') ORDER BY o.id DESC`, chat)).filter((o) => PAYING.includes(rowStep(o)))
  if (!waiting.length) return say(env, chat, 'None of your orders is waiting for a payment. Send /orders to see them.')
  if (waiting.length > 1) return say(env, chat, `Which order did you pay for? Please type the number on that order's page.\n\n${waiting.map((o) => `${o.code}: ${origin}/o/${o.token}`).join('\n')}`)
  const { order: o, custom } = (await getOrder(env.DB, 'id', waiting[0].id))!
  const said = await claimPayment(env.DB, o.id, ref, dueNow(o, custom))
  if (said === 'used') return say(env, chat, 'That number was already used for an order. Please check it in your payment app.')
  if (said === 'stop') return say(env, chat, `I could not find several of your payments.${s.telegram ? ` Please write to me: @${s.telegram}` : ' Please contact me.'}`)
  if (said === 'claimed') await alertLisha(env, s, o.token, `Check your bank for ${money(dueNow(o, custom))}\nReference ${ref}`, origin)
  await news(env, s, o.token, origin)
}

const answer = async (env: Bindings, s: Settings, m: Message, origin: string) => {
  const chat = String(m.chat.id)
  const text = (m.text ?? m.caption ?? '').trim()
  const [, word] = text.match(/^\/start\s+([\w-]{1,64})$/) ?? []
  if (word === (await pairingWord(env))) {
    await saveSettings(env.DB, { bot_chat: chat })
    return say(env, chat, 'Hello Lisha! New orders and payments will reach you here.')
  }
  if (word?.startsWith('me_')) {
    const { meta } = await env.DB.prepare("UPDATE accounts SET chat = ?1, link = '' WHERE link = ?2 AND link != ''").bind(chat, word.slice(3)).run()
    return say(env, chat, meta.changes ? 'Connected. News about all your orders will reach you here. Send /orders to see them.' : 'This link was already used. Please open your account page and press the button again.')
  }
  if (word) return followOrder(env, s, word, chat, m.from?.username ?? '', origin)
  if (text === '/orders') {
    const list = await listOrders(env.DB, `${MINE} ORDER BY o.id DESC`, chat)
    return say(env, chat, list.length ? list.slice(0, 10).map((o) => `${o.code}: ${BUYER_STEPS[rowStep(o)]}\n${o.what.slice(0, 200)}\n${origin}/o/${o.token}`).join('\n\n') : 'I do not know any of your orders yet. Open your order page and press "Get news on Telegram".')
  }
  const ref = cleanRef(text)
  if (ref) return takeReference(env, s, ref, chat, origin)
  if (!text) return say(env, chat, 'I cannot read pictures. Please type the 12-digit reference number from your payment app.')
  return say(env, chat, `Hello! I bring you news about your orders from Lisha's shop.\n\nTo order, visit ${origin}\nTo see your orders, send /orders\nAfter paying, send me the 12-digit reference number.${s.telegram ? `\n\nFor anything else, write to Lisha: @${s.telegram}` : ''}`)
}

export const bot = new Hono<App>()
bot.post('/bot', async (c) => {
  const word = c.req.header('x-telegram-bot-api-secret-token') ?? ''
  if (!c.env.TELEGRAM_BOT_TOKEN || !(await timingSafeEqual(word, await hookWord(c.env)))) return c.text('Not allowed', 403)
  try {
    const { message: m } = await c.req.json<{ message?: Message }>()
    if (m?.chat.type === 'private') await answer(c.env, c.get('s'), m, new URL(c.req.url).origin)
  } catch (e) {
    // Any other answer than 200 makes Telegram send the same message again and again.
    console.error('The bot could not answer', e)
  }
  return c.body(null, 200)
})

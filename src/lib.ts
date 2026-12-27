import type { Context } from 'hono'

export type Bindings = {
  DB: D1Database
  VERSION: WorkerVersionMetadata

  LOGIN_LIMIT: RateLimit
  ORDER_LIMIT: RateLimit
  /** The one Supabase user who may open the admin. */
  ADMIN_EMAIL?: string
  SUPABASE_URL: string
  SUPABASE_BUCKET: string
  /** Needed to sign in, and to add and delete photos. */
  SUPABASE_KEY?: string
  /** The bot that sends order news. Without it, buyers follow their order page and Lisha tells them herself. */
  TELEGRAM_BOT_TOKEN?: string
  /** Buyer accounts. Without both, nobody can sign in, and everything else still works. */
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** Only the tests set these, to stand in for Telegram and Google. */
  TELEGRAM_API?: string
  GOOGLE_API?: string
}
/** Someone who signed in with Google. */
export type Account = { id: number; email: string; name: string; chat: string; link: string; wishes: number[] }
export type App = { Bindings: Bindings; Variables: { s: Settings; me: Account | null } }
export type Ctx = Context<App>

/** What Lisha makes. The key is stored with each piece; the rest is what buyers see. */
export const CRAFTS = {
  crochet: { path: '/shop/crochet', name: 'Crochet', heading: 'Crochet' },
  painting: { path: '/shop/paintings', name: 'Paintings', heading: 'Paintings' },
  decor: { path: '/shop/decor', name: 'Decor', heading: 'Painted bottles, pots and more' },
}
export type Craft = keyof typeof CRAFTS
export type CustomCraft = Craft | 'other'

export type Product = {
  id: number
  slug: string
  title: string
  craft: Craft
  price: number
  kind: 'one' | 'stock' | 'made'
  stock: number
  days: number
  hours: number | null
  size: string
  materials: string
  care: string
  description: string
  option_name: string
  option_values: string
  live: number
  featured: number
  sample: number
  available: number
  image: string
}
/** What the database keeps. Where an order really stands also depends on payments and offers: see stepOf in orders.ts. */
export type Status = 'new' | 'talking' | 'confirmed' | 'making' | 'sent' | 'delivered' | 'cancelled'
export type Order = {
  id: number
  token: string
  /** The date and order number in hexadecimal. It names an order but never opens one. */
  code: string
  customer_id: number
  account_id: number | null
  status: Status
  name: string
  pincode: string
  needed_by: string
  gift: number
  gift_note: string
  message: string
  subtotal: number
  delivery: number
  total: number
  paid: number
  address: string
  /** The Telegram chat that follows this order, or ''. */
  chat: string
  /** Where news goes: that chat, or else the one of its account. */
  reach: string
  courier: string
  tracking: string
  tracking_url: string
  rest_at: string
  refunded: number
  untold: string
  hold_until: string
  created_at: string
  /** The reference number the buyer sent and Lisha has not checked yet, or null. */
  claim: string | null
  /** How often Lisha could not find a payment for this order. */
  missing: number
}
export type OrderItem = { id: number; product_id: number | null; title: string; choice: string; image: string; price: number; qty: number; kind: Product['kind'] | null; days: number | null }
/** What a buyer asked for in a custom order, and what Lisha offered. */
export type Custom = {
  order_id: number
  craft: CustomCraft
  idea: string
  like_title: string
  /** Empty when that piece is no longer in the shop. */
  like_slug: string | null
  size: string
  colours: string
  budget: string
  photos: string[]
  includes: string
  advance: number
  ready_by: string
  quoted_at: string
  agreed_at: string
  /** The price the buyer suggested, or 0. */
  counter: number
  counter_note: string
  final: number
}
export type OrderEvent = { id: number; text: string; image: string; shared: number; created_at: string }
export type Customer = {
  id: number
  phone: string
  name: string
  telegram: string
  address: string
  notes: string
  follow_up_on: string
  follow_up_note: string
}

/** Everything Lisha can change under Shop in the admin, with what a new shop starts with. */
export const DEFAULTS = {
  /** Nobody can order until this is set. */
  upi_id: '',
  upi_name: '',
  telegram: '',
  instagram: 'manifesting_the_art',
  threads: 'manifesting_the_art',
  youtube: 'lishabhojwani1161',
  email: 'bhojwanilisha@gmail.com',
  bot_name: '',
  /** Lisha's own chat with the bot, for alerts. */
  bot_chat: '',
  headline: 'Crocheted and painted by me, Lisha.',
  intro: 'Flowers that never wilt, soft little friends, small paintings, and bottles painted by hand.',
  hero: '',
  about: 'I crochet and I paint, and I enjoy it far too much to keep it all to myself. So, welcome to my shop!\n\nSome days it is yarn: flowers that never need water, soft toys, little things to wear or carry. Other days it is paint, on a canvas, a clay pot, or an old glass bottle I could not leave plain.\n\nI paint each canvas only once. If one makes you smile, take it home before somebody else does.\n\nAnd if you cannot decide, write to me. I will happily talk about yarn and paint with you.',
  about_image: '',
  city: '',
  delivery: 80,
  free_above: 1500,
  extra_days: 0,
  hold_hours: 12,
  reply_text: 'I reply to every message myself.',
  pay_text: 'You pay by UPI, straight to me, on your own order page. If I cannot send your order, you get everything back.',
  returns_text: 'If your parcel arrives damaged, send me a photo within 24 hours and I will repair it, replace it or refund you.',
  custom_off: '',
  // What custom pieces start from. 0 shows nothing.
  custom_crochet: 0,
  custom_painting: 0,
  custom_decor: 0,
  custom_budgets: '₹500 to ₹1,000\n₹1,000 to ₹2,500\n₹2,500 to ₹5,000\nMore than ₹5,000',
  custom_terms: 'One small change is included before I start. It is made by hand, so it will be close to your photo, not a copy of it. If I cannot finish it, you get back everything you paid.',
  away: '',
  away_text: 'I am away for a few days. You can look around, and ordering opens again soon.',
  seller_name: '',
  seller_address: '',
  seller_contact: '',
}
export type Settings = typeof DEFAULTS

/** Whether anyone can order right now. */
export const isOpen = (s: Settings) => !!s.upi_id && !s.away

export const loadSettings = async (db: D1Database): Promise<Settings> => {
  const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()
  return { ...DEFAULTS, ...Object.fromEntries(results.map(({ key, value }) => [key, typeof DEFAULTS[key as keyof Settings] === 'number' ? Number(value) : value])) }
}
export const saveSettings = (db: D1Database, values: Partial<Settings>) =>
  db.batch(
    Object.entries(values).map(([k, v]) =>
      db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(k, String(v)),
    ),
  )

export const money = (n: number) => `₹${n.toLocaleString('en-IN')}`
/** Every picture is stored twice: `name.webp` and a small `name-s.webp`. */
export const small = (src: string) => src.replace(/\.(\w+)$/, '-s.$1')
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export const iso = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 19) + 'Z'
const zone = { timeZone: 'Asia/Kolkata' } as const
export const today = () => new Date().toLocaleDateString('en-CA', zone)
// Building a formatter is slow, and a list of orders shows hundreds of dates, so these are made once.
const dayFormat = new Intl.DateTimeFormat('en-IN', { ...zone, day: 'numeric', month: 'short' })
const timeFormat = new Intl.DateTimeFormat('en-IN', { ...zone, hour: 'numeric', minute: '2-digit', hour12: true })
export const isDate = (v: string) => !Number.isNaN(Date.parse(v))
/** "28 Dec" for a date or a time. */
export const day = (v: string) => (isDate(v) ? dayFormat.format(new Date(v)) : v)
/** "28 Dec, 6:00 pm" */
export const moment = (v: string) => (isDate(v) ? `${day(v)}, ${timeFormat.format(new Date(v))}` : v)

/** Returns +<country><number>, or '' when it cannot be a phone number. Bare numbers are read as Indian. */
export const cleanPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, '')
  if (raw.trim().startsWith('+') && !digits.startsWith('91')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : ''
  const local = digits.replace(/^(0|91)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : ''
}
export const cleanHandle = (raw: string) => {
  const h = raw.trim().replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, '').replace(/^@/, '').replace(/[/?].*$/, '')
  return /^[a-z]\w{4,31}$/i.test(h) ? h : ''
}
/** The username in an Instagram, Threads or YouTube link or @name, or ''. */
export const cleanProfile = (raw: string) =>
  raw.trim().match(/^(?:(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|threads\.(?:com|net)|youtube\.com)\/)?@?([\w.-]{1,30})\/?(?:\?.*)?$/i)?.[1] ?? ''
export const cleanEmail = (raw: string) => (/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[a-z]{2,}$/i.test(raw.trim()) ? raw.trim() : '')
/** An address like name@bank, or ''. */
export const cleanUpi = (raw: string) => (/^[\w.-]{2,}@[a-z][a-z0-9]+$/i.test(raw.trim()) ? raw.trim() : '')
export const slugify = (v: string) =>
  v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'piece'

export const tgLink = (handle: string, text = '') => `https://t.me/${handle}${text && `?text=${encodeURIComponent(text)}`}`

/** Form fields as trimmed strings. */
export const fields = async (c: Ctx) => {
  const body = await c.req.parseBody()
  return (name: string, max = 200) => (typeof body[name] === 'string' ? (body[name] as string).trim().slice(0, max) : '')
}

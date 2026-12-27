import { day, iso, moment, money } from './lib'
import type { Settings } from './lib'
import { PAYING, dueNow, holdState, owed, stepOf } from './orders'
import type { FullOrder, Step } from './orders'
import { offerEnds } from './requests'

// What Lisha says to a buyer at each step. The order page, the bot and the messages she copies all use these words,
// so a buyer never reads two different stories.

/** The same steps as in the admin, named for the buyer. */
export const BUYER_STEPS: Record<Step, string> = {
  price: 'I am working out your price',
  counter: 'I am thinking about your price',
  yes: 'Your price is ready',
  pay: 'Waiting for your payment',
  short: 'Part of the payment is missing',
  stuck: 'Paid, and I am checking your pieces',
  check: 'I am checking your payment',
  confirmed: 'Confirmed',
  making: 'On my table',
  rest: 'Ready, one payment left',
  sent: 'On its way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

/** A headline and one or two sentences about where the order stands. */
export const words = (full: FullOrder, s: Settings): [string, string] => {
  const { order: o, custom: c } = full
  const step = stepOf(o, c)
  const due = money(dueNow(o, c))
  const back = owed(o)
  switch (step) {
    case 'price':
      return ['Thank you. I am looking at your idea.', `Your price will show up on your order page. Nothing to pay until you say yes. ${s.reply_text}`.trim()]
    case 'counter':
      return ['I have your price.', `You suggested ${money(c!.counter)}. I will say yes, or tell you my last price. You can still say yes to ${money(o.total)}.`]
    case 'yes':
      if (offerEnds(c!) <= iso()) return ['This price has ended.', 'Yarn, paint and my free days change. Ask me, and I will give you a new one.']
      return c!.final
        ? ['Here is my last price.', `I can make it for ${money(o.total)}, ready by ${day(c!.ready_by)}. Say yes on your order page if you like it.`]
        : ['Here is your price.', `I can make it for ${money(o.total)}, ready by ${day(c!.ready_by)}. Say yes on your order page, or suggest another price there.`]
    case 'pay':
      if (holdState(full) === 'ended') return ['Your pieces are no longer held.', 'The time to pay has passed, so someone else can take them now. You can ask me to hold them again on your order page.']
      if (o.missing) return ['I could not find your payment.', `Please check the 12-digit reference number in your payment app and send it again. If you have not paid yet, the amount is ${due}.`]
      if (c) return ['Thank you! One payment and I start.', `Pay ${due} by UPI${dueNow(o, c) < o.total ? ` now, and the other ${money(o.total - dueNow(o, c))} when it is ready` : ''}.`]
      return [`Pay ${due} to confirm your order.`, holdState(full) === 'live' ? `Pay by UPI, then send me the 12-digit reference number. I hold your pieces until ${moment(o.hold_until)}.` : 'Pay by UPI, then send me the 12-digit reference number.']
    case 'short':
      return [`${due} is still missing.`, `I received ${money(o.paid)}. Please send the rest, and I confirm your order.`]
    case 'stuck':
      return ['Your payment is here. Thank you!', 'One of your pieces needs a closer look before I can confirm. I will write to you soon. If I cannot send it, you get everything back.']
    case 'check':
      return ['Thank you. I am checking my bank.', `I look for your payment${o.claim ? ` with the number ${o.claim}` : ''} and confirm as soon as I see it. ${s.reply_text}`.trim()]
    case 'confirmed':
      return o.rest_at ? ['Everything is paid. Thank you!', 'I pack it next and send you the tracking number.'] : ['Your order is confirmed.', `I received ${money(o.paid)}. It is next on my table${c?.ready_by ? `, and ready by ${day(c.ready_by)}` : ''}.`]
    case 'making':
      return o.rest_at ? ['Everything is paid. Thank you!', 'I pack it next and send you the tracking number.'] : ['Your order is on my table.', 'I am making it or packing it right now.']
    case 'rest':
      return ['It is ready! One payment left.', `Please pay the other ${due} by UPI, and I send it to you.`]
    case 'sent':
      return ['Your order is on its way.', o.tracking ? `${o.courier || 'The courier'} brings it. Your tracking number is ${o.tracking}.` : `${o.courier || 'The courier'} brings it.`]
    case 'delivered':
      return ['Your order has arrived.', 'I would love to see a photo of it in its new home.']
    case 'cancelled':
      return [
        c && !o.paid ? 'This request is closed.' : 'This order is cancelled.',
        back ? `I am sending ${money(back)} back to you.` : o.refunded ? `I have sent ${money(o.refunded)} back to you.` : 'If that is a surprise, please write to me.',
      ]
  }
}

/** The whole message for this moment, ready for Telegram, WhatsApp or SMS. */
export const message = (full: FullOrder, s: Settings, origin: string) => {
  const { order: o, items, custom: c } = full
  const step = stepOf(o, c)
  const [title, lead] = words(full, s)
  const lines = [`Order ${o.code}`, '', title, lead, '']
  if (PAYING.includes(step) && holdState(full) !== 'ended' && s.upi_id)
    lines.push(`Amount: ${money(dueNow(o, c))}`, `UPI ID: ${s.upi_id}`, ...(s.upi_name ? [`Name in your app: ${s.upi_name}`] : []), '', 'After you pay, send me the 12-digit reference number from your payment app, here or on your order page.', '')
  if (step === 'confirmed' || step === 'sent')
    lines.push(
      ...items.map((i) => `${i.qty} x ${i.title}${i.choice && ` (${i.choice})`}, ${money(i.price * i.qty)}`),
      `Delivery: ${o.delivery ? money(o.delivery) : 'free'}`,
      `Total: ${money(o.total)}`,
      ...(o.paid < o.total ? [`Paid: ${money(o.paid)}`] : []),
      '',
    )
  if (step === 'sent' && o.tracking_url) lines.push(`Follow your parcel: ${o.tracking_url}`)
  return [...lines, `Your order page: ${origin}/o/${o.token}`].join('\n')
}

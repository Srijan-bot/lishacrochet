import { Hono } from 'hono'
import { forgetMe, googleFinish, googleReady, googleStart, newLink, shopPath } from './auth'
import { startLink } from './bot'
import { Icon, NAME, Page } from './layout'
import { day, money, small } from './lib'
import type { App, Product, Settings } from './lib'
import { listOrders, rowStep } from './orders'
import type { Row } from './orders'
import { removePhotos, sizes } from './photos'
import { MAKES, listDrafts } from './requests'
import { Grid } from './shop'
import { BUYER_STEPS } from './words'

// Orders, saved pieces and drafts in one place. Without an account the same page shows what this phone remembers.

export const account = new Hono<App>()

const NOTES: Record<string, string> = {
  draft: 'Your draft is saved.',
  draft_text: 'Your draft is saved, but some photos did not come through. Open it to add them again.',
  google: 'The sign-in did not work. Please try again.',
  gone: 'Your account is deleted. Your orders still open with their links.',
}

const Orders = ({ list }: { list: Row[] }) =>
  list.length ? (
    <ul class="mine">
      {list.map((o) => (
        <li><a href={`/o/${o.token}`}>
          {o.image ? <img src={small(o.image)} alt="" width="56" height="70" loading="lazy" /> : <span class="nopic" />}
          <span><b>{o.what}</b><small>{o.code}, {day(o.created_at)}</small><i>{BUYER_STEPS[rowStep(o)]}</i></span>
          <b>{o.total > 0 && money(o.total)}</b>
        </a></li>
      ))}
    </ul>
  ) : <p>No orders yet.</p>

const Saved = ({ list, s }: { list: Product[]; s: Settings }) =>
  list.length ? <Grid list={list} s={s} /> : <p>Tap the heart on a piece and it waits for you here.</p>

const pieces = async (db: D1Database, ids: number[]) =>
  (await db.prepare('SELECT * FROM shelf WHERE live = 1 AND id IN (SELECT value FROM json_each(?)) ORDER BY id DESC').bind(JSON.stringify(ids)).all<Product>()).results

account.get('/me', async (c) => {
  const s = c.get('s')
  const me = c.get('me')
  const note = NOTES[c.req.query('note') ?? '']
  if (!me)
    return c.html(
      <Page c={c} title={`My orders and saved pieces | ${NAME}`} at="/me" hidden>
        <section class="band">
          {note && <p class="alert" role="alert">{note}</p>}
          <h1>Your orders and saved pieces</h1>
          {googleReady(c.env) ? (
            <>
              <p>Sign in to see them on any phone, and to save custom ideas as drafts. You can always order without signing in.</p>
              <a class="buy" href="/me/google">Continue with Google</a>
              <p class="fine">I only see your name and email address, and I use them only for your account.</p>
            </>
          ) : <p>This phone remembers them for you.</p>}
        </section>
        <div data-here><section class="band"><p class="empty">Looking on this phone…</p></section></div>
      </Page>,
    )
  const [orders, saved, drafts] = await Promise.all([listOrders(c.env.DB, 'o.account_id = ? ORDER BY o.id DESC', me.id), pieces(c.env.DB, me.wishes), listDrafts(c.env.DB, me.id)])
  return c.html(
    <Page c={c} title={`My account | ${NAME}`} at="/me" hidden>
      <section class="band">
        {note && <p class="note" role="status">{note}</p>}
        <h1>Hello, {me.name}</h1>
        <h2>Your orders</h2>
        <Orders list={orders} />
        {s.bot_name && (me.chat ? (
          <form method="post" action="/me/quiet"><p class="fine">News about your orders reaches you on Telegram. <button class="link">Stop it</button></p></form>
        ) : (
          <>
            <a class="quiet" href={startLink(s, `me_${me.link}`)} target="_blank" rel="noopener"><Icon name="send" /> Get news on Telegram</a>
            <p class="fine">Press START there, and news about all your orders reaches you.</p>
          </>
        ))}
      </section>
      <section class="band">
        <h2>Saved pieces</h2>
        <Saved list={saved} s={s} />
      </section>
      <section class="band">
        <h2>Drafts of your ideas</h2>
        {drafts.length ? (
          <ul class="mine">
            {drafts.map((d) => (
              <li>
                <a href={`/custom?draft=${d.id}`}>
                  {d.photos[0] ? <img src={small(d.photos[0])} alt="" width="56" height="70" loading="lazy" /> : <span class="nopic" />}
                  <span><b>{d.idea.idea.slice(0, 80) || (d.idea.craft ? MAKES[d.idea.craft].title : 'An idea without words')}</b><small>Saved {day(d.updated_at)}</small></span>
                </a>
                <form method="post" action={`/me/drafts/${d.id}/delete`} data-confirm="Delete this draft and its photos?"><button class="link">Delete</button></form>
              </li>
            ))}
          </ul>
        ) : !s.custom_off && <p>Start one on the <a href="/custom">custom order page</a> and press "Save as a draft".</p>}
      </section>
      <section class="band">
        <h2>Your account</h2>
        <p>Signed in as {me.email}</p>
        <form method="post" action="/me/out"><button class="quiet">Sign out</button></form>
        <form method="post" action="/me/delete" data-confirm="Delete your account, saved pieces and drafts? Your orders stay with me and open only with their links."><button class="link">Delete my account</button></form>
      </section>
    </Page>,
  )
})

// ---------- Google ----------

account.get('/me/google', (c) => (googleReady(c.env) ? c.redirect(googleStart(c, shopPath(c.req.query('to') || '/me'))) : c.redirect('/me')))
account.get('/me/google/back', async (c) => c.redirect((googleReady(c.env) && (await googleFinish(c))) || '/me?note=google'))

account.post('/me/out', (c) => {
  forgetMe(c)
  return c.redirect('/', 303)
})

// ---------- What the shop script sends ----------

const ids = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter(Number.isSafeInteger).slice(0, 100) : [])
const tokens = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((t) => /^[0-9a-f]{32}$/.test(t)).slice(0, 30) : [])
type Here = { wishes?: unknown; orders?: unknown }
const readHere = async (text: string): Promise<Here> => {
  try {
    return (JSON.parse(text) as Here | null) ?? {}
  } catch {
    return {}
  }
}

/** For people without an account: what this phone remembers, as a piece of the page. */
account.post('/me/here', async (c) => {
  const here = await readHere(await c.req.text())
  const [orders, saved] = await Promise.all([
    listOrders(c.env.DB, 'o.token IN (SELECT value FROM json_each(?)) ORDER BY o.id DESC', JSON.stringify(tokens(here.orders))),
    pieces(c.env.DB, ids(here.wishes)),
  ])
  return c.html(
    <>
      <section class="band"><h2>Orders from this phone</h2><Orders list={orders} /></section>
      <section class="band"><h2>Saved pieces</h2><Saved list={saved} s={c.get('s')} /></section>
    </>,
  )
})

account.use('/me/*', async (c, next) => (c.get('me') ? next() : c.redirect('/me', 303)))

/** Moves what the phone remembers into the account. An order that already belongs to someone stays theirs. */
account.post('/me/bring', async (c) => {
  const me = c.get('me')!.id
  const here = await readHere(await c.req.text())
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO wishes (account_id, product_id) SELECT ?, id FROM products WHERE id IN (SELECT value FROM json_each(?)) ON CONFLICT DO NOTHING').bind(me, JSON.stringify(ids(here.wishes))),
    c.env.DB.prepare('UPDATE orders SET account_id = ? WHERE account_id IS NULL AND token IN (SELECT value FROM json_each(?))').bind(me, JSON.stringify(tokens(here.orders))),
  ])
  return c.body(null, 204)
})
account.post('/me/wish/:id{[0-9]+}/:on{on|off}', async (c) => {
  const on = c.req.param('on') === 'on'
  const sql = on ? 'INSERT INTO wishes (account_id, product_id) SELECT ?, id FROM products WHERE id = ? ON CONFLICT DO NOTHING' : 'DELETE FROM wishes WHERE account_id = ? AND product_id = ?'
  await c.env.DB.prepare(sql).bind(c.get('me')!.id, Number(c.req.param('id'))).run()
  return c.body(null, 204)
})

account.post('/me/quiet', async (c) => {
  await c.env.DB.prepare("UPDATE accounts SET chat = '', link = ? WHERE id = ?").bind(newLink(), c.get('me')!.id).run()
  return c.redirect('/me', 303)
})
account.post('/me/drafts/:id/delete', async (c) => {
  const photos = await c.env.DB.prepare('DELETE FROM drafts WHERE id = ? AND account_id = ? RETURNING photos').bind(Number(c.req.param('id')), c.get('me')!.id).first<string>('photos')
  const list: string[] = JSON.parse(photos ?? '[]')
  if (list.length) await removePhotos(c.env, list.flatMap(sizes))
  return c.redirect('/me', 303)
})
account.post('/me/delete', async (c) => {
  const me = c.get('me')!.id
  const photos = (await listDrafts(c.env.DB, me)).flatMap((d) => d.photos)
  // Its drafts and saved pieces go with it. Its orders stay, without an owner.
  await c.env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(me).run()
  if (photos.length) await removePhotos(c.env, photos.flatMap(sizes))
  forgetMe(c)
  return c.redirect('/me?note=gone', 303)
})

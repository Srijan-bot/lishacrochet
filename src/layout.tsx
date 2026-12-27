import { raw } from 'hono/html'
import type { Child } from 'hono/jsx'
import { CRAFTS, money, tgLink } from './lib'
import type { Ctx } from './lib'

// What every shop page shares: the header, menu, footer, icons and form fields.

export const NAME = 'Lisha Crocher and painting'

export const Icon = ({ name }: { name: 'bag' | 'menu' | 'plus' | 'send' | 'close' | 'copy' | 'heart' | 'person' | 'instagram' | 'threads' | 'youtube' | 'mail' }) => {
  const d = {
    bag: 'M5 8h14l1 12H4L5 8Zm3.5 2.5V7a3.5 3.5 0 0 1 7 0v3.5',
    menu: 'M4 7h16M4 12h16M4 17h16',
    plus: 'M12 5v14M5 12h14',
    send: 'M21 4 3 11.2l6 2.3M21 4l-3.2 15.5L9 13.5M21 4 9 13.5m0 0V20l3.4-4.1',
    close: 'M6 6l12 12M18 6 6 18',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    heart: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20Z',
    instagram: 'M8 3.5h8A4.5 4.5 0 0 1 20.5 8v8a4.5 4.5 0 0 1-4.5 4.5H8A4.5 4.5 0 0 1 3.5 16V8A4.5 4.5 0 0 1 8 3.5ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM17 7h.01',
    threads: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm0-4v5.5a2.4 2.4 0 0 0 4.8 0V12A8.8 8.8 0 1 0 17 19.2',
    youtube: 'M6 5.5h12A3.5 3.5 0 0 1 21.5 9v6a3.5 3.5 0 0 1-3.5 3.5H6A3.5 3.5 0 0 1 2.5 15V9A3.5 3.5 0 0 1 6 5.5ZM10 9l5 3-5 3V9Z',
    mail: 'M3.5 5.5h17v13h-17zM4 6l8 7 8-7',
    person: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.6-4 3.5-6 7.5-6s6.9 2 7.5 6',
  }[name]
  return (
    <svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

// The same links sit in the header on wide screens and in the menu on phones.
const NAV = [...Object.values(CRAFTS), { path: '/custom', name: 'Custom order' }, { path: '/#lisha', name: 'About me' }]
const NavLinks = ({ at }: { at?: string }) => (
  <>{NAV.map(({ path, name }) => <a href={path} aria-current={at === path ? 'page' : undefined}>{name}</a>)}</>
)

type PageProps = { c: Ctx; title: string; description?: string; image?: string; at?: string; hidden?: boolean; children: Child }

export const Page = ({ c, title, description, image = '/share.png', at, hidden, children }: PageProps) => {
  const s = c.get('s')
  const me = c.get('me')
  const origin = new URL(c.req.url).origin
  const version = c.env.VERSION.id.slice(0, 8)
  return (
    <>
      {raw('<!DOCTYPE html>')}
      <html lang="en-IN">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <title>{title}</title>
          <meta name="description" content={description ?? s.intro} />
          {hidden && <meta name="robots" content="noindex" />}
          <meta name="theme-color" content="#C2185B" />
          <meta property="og:site_name" content={NAME} />
          <meta property="og:title" content={title} />
          <meta property="og:description" content={description ?? s.intro} />
          <meta property="og:image" content={origin + image} />
          <link rel="icon" href="/icon.svg" />
          <link rel="apple-touch-icon" href="/icon-180.png" />
          <link rel="manifest" href="/manifest.webmanifest" />
          <link rel="preload" href="/fonts/shrikhand.woff2" as="font" type="font/woff2" crossorigin="" />
          <link rel="stylesheet" href={`/shop.css?v=${version}`} />
          <script src={`/shop.js?v=${version}`} type="module"></script>
        </head>
        <body data-me={me ? JSON.stringify(me.wishes) : undefined}>
          <a class="skip" href="#main">Skip to the shop</a>
          {s.away && <p class="notice">{s.away_text}</p>}
          <header class="top">
            <a class="logo" href="/" aria-label={`${NAME}, home`}>
              <img src="/logo.svg" alt="" width="124" height="80" />
            </a>
            <nav aria-label="Shop"><NavLinks at={at} /></nav>
            <a class="me-link" href="/me" aria-label={me ? 'My account' : 'My orders and saved pieces'}><Icon name="person" /></a>
            <a class="bag-link" href="/bag">
              <Icon name="bag" />
              <span class="sr">Your bag</span>
              <b data-count hidden></b>
            </a>
            <button class="menu-button" data-open="#menu" aria-haspopup="dialog"><Icon name="menu" /> Menu</button>
          </header>
          <main id="main">{children}</main>
          <footer>
            <img src="/logo-white.svg" alt={NAME} width="190" height="122" loading="lazy" />
            <div>
              <h2>Good to know</h2>
              <p>{s.pay_text}</p>
              <p>{s.returns_text}</p>
              <p>
                Delivery is {money(s.delivery)}
                {s.free_above > 0 && `, and free on orders of ${money(s.free_above)} or more`}.
              </p>
              <p><a href="/#lisha">About me</a></p>
            </div>
            {(s.instagram || s.threads || s.youtube || s.email || s.bot_name || s.seller_name || s.seller_address || s.seller_contact) && <div>
              <h2>Reach me</h2>
              <ul class="social">
                {s.instagram && <li><a href={`https://www.instagram.com/${s.instagram}/`} target="_blank" rel="noopener"><Icon name="instagram" /> Instagram</a></li>}
                {s.threads && <li><a href={`https://www.threads.com/@${s.threads}`} target="_blank" rel="noopener"><Icon name="threads" /> Threads</a></li>}
                {s.youtube && <li><a href={`https://www.youtube.com/@${s.youtube}`} target="_blank" rel="noopener"><Icon name="youtube" /> YouTube</a></li>}
                {s.email && <li><a href={`mailto:${s.email}`} aria-label={`Email: ${s.email}`}><Icon name="mail" /> {s.email}</a></li>}
                {s.bot_name && <li><a href={tgLink(s.bot_name)} target="_blank" rel="noopener" aria-label={`Telegram: ${s.bot_name}`}><Icon name="send" /> @{s.bot_name}</a></li>}
              </ul>
              {s.seller_name && <p>{s.seller_name}</p>}
              {s.seller_address && <p>{s.seller_address}</p>}
              {s.seller_contact && <p>Questions or complaints: {s.seller_contact}</p>}
            </div>}
          </footer>
          <dialog class="menu" id="menu" aria-label="Menu">
            <div>
              <img src="/logo-white.svg" alt="" width="124" height="80" />
              <button class="menu-button" data-close><Icon name="close" /> Close</button>
            </div>
            <nav aria-label="Shop"><NavLinks at={at} /><a href="/me" aria-current={at === '/me' ? 'page' : undefined}>My orders and saved pieces</a></nav>
          </dialog>
          <dialog class="sheet" id="added" aria-labelledby="added-title">
            <button class="round" data-close aria-label="Close"><Icon name="close" /></button>
            <img alt="" width="96" height="120" />
            <div>
              <h2 id="added-title">In your bag</h2>
              <p></p>
            </div>
            <a class="buy" href="/bag" autofocus>See my bag</a>
            <button class="quiet" data-close>Keep looking</button>
          </dialog>
        </body>
      </html>
    </>
  )
}

export const Field = ({ name, label, hint, error, value, ...input }: { name: string; label: string; hint?: string; error?: string; value?: string; [k: string]: unknown }) => (
  <p class={error ? 'field bad' : 'field'} data-part={name}>
    <label for={name}>{label}</label>
    <input id={name} name={name} value={value} aria-describedby={hint || error ? `${name}-hint` : undefined} aria-invalid={error ? 'true' : undefined} {...input} />
    {(error || hint) && <small id={`${name}-hint`}>{error ?? hint}</small>}
  </p>
)

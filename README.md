# Lisha Crocher and painting

A phone-first shop for crochet and paintings. Buyers fill a bag on the website and send the order to Lisha on Telegram. Lisha runs everything from the admin at `/admin`: orders, customers, pieces, photos and all the shop's text.

It runs on Cloudflare: one Worker, a D1 database, and an R2 bucket for photos.

## Try it on this computer

You need Node 22.19 or newer.

```
npm install
npm run setup
npm run samples
npm run dev
```

Open http://localhost:8787 for the shop and http://localhost:8787/admin for the admin. The admin key is the `ADMIN_KEY` line in the `.dev.vars` file, which `npm run setup` creates.

`npm run samples` adds ten example pieces, all marked "Sample". You can remove them with one button under Pieces.

## Put it online

1. Sign in to Cloudflare: `npx wrangler login`
2. Create the database: `npx wrangler d1 create lisha-shop`. If you already have a D1 database, skip this step.
3. Open `wrangler.jsonc`. Set `database_id` to your database's id and `database_name` to its name.
4. Create the photo storage: `npx wrangler r2 bucket create lisha-media`. If Cloudflare says R2 is not enabled, open Storage & databases, R2, Overview in the dashboard and switch it on first.
5. Create the tables: `npm run migrate`
6. Publish: push to GitHub. The `lishacrochet` Worker is connected to the repository and publishes every push to `main`. To publish from this computer instead, run `npm run deploy`.
7. Set the two keys. Each must be at least 20 characters, and different from the ones in `.dev.vars`:
   - `npx wrangler secret put ADMIN_KEY` is the key Lisha signs in with. Save it in a password manager.
   - `npx wrangler secret put SESSION_KEY` can be any long random text. Nobody types it again.
8. Open `/admin` on the new address and follow the list called "Before you open the shop". Ordering stays closed until a Telegram username is saved.

To use your own domain, open the Worker in the Cloudflare dashboard and add it under Settings, Domains & Routes.

Changing either key signs every device out.

If you add a file to `migrations/`, run `npm run migrate` before you push. Publishing does not change the database.

## Get a Telegram alert for every order (optional)

Without this, new orders wait in the admin and in the buyer's own Telegram message. With it, Lisha also gets a message when a buyer places an order but forgets to press Send.

1. In Telegram, open @BotFather, send `/newbot`, and copy the token it gives you.
2. Run `npx wrangler secret put TELEGRAM_BOT_TOKEN` and paste the token.
3. In the admin, open Shop. Send the word shown there to your new bot, then press Connect.

## How an order moves

| Stage | What it means | Stock |
| --- | --- | --- |
| Waiting for their message | Saved on the website | Held for 12 hours (you can change this) |
| To confirm | Their Telegram message arrived | Held for 48 more hours |
| Confirmed | You said yes | Taken out of stock |
| Making and packing, On its way, Delivered | The buyer follows this on their order page | |
| Cancelled | Pieces go back on sale | Returned |

## Logo

The vector files are in `brand/`: the full logo, the round mark and the app icon, in colour, white and one colour. `telegram-photo.png` is ready to use as the Telegram profile picture.

To change the small line under the name, for example to "Crochet and painting":

```
npm run logo -- "Crochet and painting"
```

That updates every logo file. Change the name in page titles in `src/shop.tsx` (`NAME`) and `public/manifest.webmanifest`.

## For developers

| Path | What is in it |
| --- | --- |
| `src/shop.tsx` | Storefront pages |
| `src/admin.tsx` | Admin pages |
| `src/orders.ts` | Prices, stock, holds, order stages, Telegram messages |
| `src/auth.ts` | Admin sign-in |
| `src/lib.ts` | Types, settings and small helpers |
| `public/` | Styles, browser scripts, fonts, logo, sample art |
| `migrations/` | Database tables |
| `reports/`, `research_notes/` | The buyer and design research behind the shop |

- `npm run check` checks the types.
- `npm test` runs the whole shop against a temporary database.
- `npm run art` redraws the hero flowers and the sample pictures.

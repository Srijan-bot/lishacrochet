# Lisha Crocher and painting

A phone-first shop for crochet, paintings and painted decor such as bottles, pots and mugs. Buyers fill a bag on the website and send the order to Lisha on Telegram, or send an idea with photos and get a price for a custom piece. Lisha runs everything from the admin at `/admin`: orders, customers, pieces, photos and all the shop's text.

It runs on Cloudflare (one Worker and a D1 database) and keeps its photos in Supabase Storage.

## Try it on this computer

You need Node 22.19 or newer.

```
npm install
npm run setup
npm run samples
npm run dev
```

Open http://localhost:8787 for the shop and http://localhost:8787/admin for the admin. To use the admin here, fill in `ADMIN_EMAIL` and `SUPABASE_KEY` (steps 4 and 6 below) in the `.dev.vars` file, which `npm run setup` creates.

`npm run samples` adds 68 example pieces, all marked "Sample". The next section says how to replace or remove them.

Photos you add on this computer go to the same bucket as the live shop's.

## Sample pieces

The samples let you try the shop before your own photos are ready. They come from `seed/samples.mjs`: 29 crochet pieces, 17 paintings and 22 painted bottles, pots and other things.

In the admin, open Pieces:

- **Replace one:** open it, add your own photo, change the name, price and story, and save. The sample pictures and the "Sample" mark go away.
- **Remove one:** press Remove next to it.
- **Remove all:** press "Remove all samples". Your own pieces stay, and test orders keep the name and price of what was ordered.

`npm run samples:live` puts them in the live shop, and `npm run samples` in the one on this computer. Running it again brings back removed samples and changes nothing else.

## Put it online

1. Sign in to Cloudflare: `npx wrangler login`
2. The database is a D1 database called `lishastorage`. Its id is in `wrangler.jsonc`. For a different one, change `database_id` and `database_name` there.
3. Create the tables: `npm run migrate`
4. Connect the photos. They go into the public Supabase bucket `products`, set under `vars` in `wrangler.jsonc`. In Supabase, open Settings, API Keys and copy a secret key (it starts with `sb_secret_`). Then run `npx wrangler secret put SUPABASE_KEY` and paste it. This key can read and change everything in the Supabase project, so never put it in a file that goes to GitHub.
5. Publish: push to GitHub. The `lishacrochet` Worker is connected to the repository and publishes every push to `main`. To publish from this computer instead, run `npm run deploy`.
6. Choose who runs the shop. In Supabase, open Authentication, Users and add a user with a password. Then run `npx wrangler secret put ADMIN_EMAIL` and type that user's email. No other user can open the admin.
7. Open `/admin` on the new address, sign in with that email and password, and follow the list called "Before you open the shop". Ordering stays closed until a Telegram username is saved.

To use your own domain, open the Worker in the Cloudflare dashboard and add it under Settings, Domains & Routes.

A device stays signed in for 60 days. Changing `ADMIN_EMAIL` or `SUPABASE_KEY` signs every device out; changing only the password does not.

If you add a file to `migrations/`, run `npm run migrate` before you push. Publishing does not change the database.

Supabase pauses free projects after about a week with little activity, and every photo and the admin sign-in stop working until you press Resume in its dashboard. It emails a warning about a week before. Only its paid plan rules this out.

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

## Custom orders

People open "Custom order" in the menu, or "Want it in another colour or size?" on a piece. They choose what it is, describe it, add up to four photos and leave a phone number. The request goes to Telegram like any order and shows in the admin with a "Custom" mark.

| Under Today | What to do |
| --- | --- |
| Needs your price | Open it, fill in what you will make, the price, the first payment and the date. Then send the message shown there by Telegram or SMS. |
| Waiting for their yes | Nothing. The buyer presses "Yes, make it" on their page. If they say yes in the chat, press "They said yes in our chat". |
| Waiting for their payment | When the money is in your account, press "The first payment is here. Confirm". From here it moves like any other order. |

- A price is good for 7 days. Changing it asks the buyer for a new yes.
- "Close request" also deletes the buyer's photos.
- For someone who asks on Instagram or in person, press "Add a custom order" under Orders.
- Starting prices, budgets, the "Good to know" text and the pause switch are in the admin under Shop.

## Logo

The vector files are in `brand/`: the full logo, the round mark and the app icon, in colour, white and one colour. `telegram-photo.png` is ready to use as the Telegram profile picture.

To change the small line under the name, for example to "Crochet and painting":

```
npm run logo -- "Crochet and painting"
```

That updates every logo file. Change the name in page titles in `src/layout.tsx` (`NAME`) and `public/manifest.webmanifest`.

## For developers

| Path | What is in it |
| --- | --- |
| `src/shop.tsx` | Storefront pages |
| `src/custom.tsx` | The custom order page, and its part of the buyer's page |
| `src/layout.tsx` | Header, menu, footer and form fields shared by the shop pages |
| `src/admin.tsx` | Admin pages |
| `src/orders.ts` | Prices, stock, holds, order stages, Telegram messages |
| `src/requests.ts` | Custom orders: saving ideas and photos, prices, the buyer's yes, messages |
| `src/photos.ts` | Saving, reading and deleting photos in Supabase |
| `src/auth.ts` | Admin sign-in |
| `src/lib.ts` | Types, settings and small helpers |
| `public/` | Styles, browser scripts, fonts, logo, sample art |
| `migrations/` | Database tables |
| `seed/samples.mjs` | The sample pieces |
| `scripts/art/` | Code that draws the sample pictures: crochet, paintings and decor |
| `reports/`, `research_notes/` | The buyer and design research behind the shop |

- `npm run check` checks the types.
- `npm test` runs the whole shop against a temporary database.
- `npm run art` redraws the hero flowers and the sample pictures. Add names to redraw only those: `npm run art -- tulips lantern`.

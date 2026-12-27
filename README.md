# Lisha Crocher and painting

A phone-first shop for crochet, paintings and painted decor such as bottles, pots and mugs. Buyers fill a bag, pay by UPI straight to Lisha, and follow the order on its own page and through a Telegram bot. Or they send an idea with photos and get a price for a custom piece. Lisha runs everything from the admin at `/admin`: orders, customers, pieces, photos and all the shop's text.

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
7. Open `/admin` on the new address, sign in with that email and password, and follow the list called "Before you open the shop". Ordering stays closed until a UPI ID is saved.

To use your own domain, open the Worker in the Cloudflare dashboard and add it under Settings, Domains & Routes.

A device stays signed in for 60 days. Changing `ADMIN_EMAIL` or `SUPABASE_KEY` signs every device out, and deleting or banning the user in Supabase does so within a minute. Changing only the password does not.

To hand the admin to another person, do step 6 again with their email. Adding the user in Supabase is not enough, because only the email in `ADMIN_EMAIL` gets in.

If you add a file to `migrations/`, run `npm run migrate` before you push. Publishing does not change the database.

Supabase pauses free projects after about a week with little activity, and every photo and the admin sign-in stop working until you press Resume in its dashboard. It emails a warning about a week before. Only its paid plan rules this out.

## Connect the Telegram bot

The bot tells buyers how to pay, that their order is confirmed, and the tracking number. It also tells Lisha about every order and payment.

1. In Telegram, open @BotFather. Send `/newbot` for a new bot, or `/revoke` to get a new token for the one you have.
2. Run `npx wrangler secret put TELEGRAM_BOT_TOKEN` and paste the token. Anyone with this token controls the bot, so never put it in a chat or a file.
3. In the admin of the live shop, open Shop and press "Connect the bot".
4. Press "Get alerts on my Telegram", then START. Do this with Lisha's own Telegram.

After a new token, do steps 2 and 3 again. A buyer has to press START once before the bot can write to them. That is a Telegram rule. For everyone else, the admin shows the finished message with buttons for WhatsApp, SMS and Copy. The order page always shows the same news, so the shop also works when Telegram does not.

## Let buyers sign in with Google

An account keeps orders, saved pieces and drafts of custom ideas together on every phone. Nobody needs one to buy. The sign-in button shows up once both values below are set.

1. In the [Google Cloud console](https://console.cloud.google.com/auth/clients), open or create an OAuth client of the type "Web application".
2. Under "Authorized redirect URIs", add `https://YOUR-SHOP-ADDRESS/me/google/back`. The admin shows the exact address under Shop. For trying it on this computer, also add `http://localhost:8787/me/google/back`.
3. Run `npx wrangler secret put GOOGLE_CLIENT_ID` and paste the client ID.
4. Run `npx wrangler secret put GOOGLE_CLIENT_SECRET` and paste the client secret.
5. Under Audience in the Google console, publish the app. While it is in testing, only the test users listed there can sign in.

## How an order moves

| Under Today | What it means | What to do |
| --- | --- | --- |
| Waiting for payment | The buyer sees the UPI ID, the amount and a button that opens their UPI app | Nothing. The pieces are held for 12 hours (you can change this) and then go back on sale. |
| Check this payment | The buyer typed the 12-digit reference number of their payment | Find the money in your bank app and type the amount you see. A screenshot is not proof. |
| Part of the money is missing | You received less than the total | Nothing. The buyer is asked for the rest. |
| Confirmed | Paid. The buyer gets the order code and details, and the stock goes down | Make or pack it. |
| On its way | You typed the courier and tracking number (AWB) | The buyer gets the number. Mark it as delivered later. |
| Send money back | A paid order was cancelled | Send it from your UPI app and note it. |
| Tell these buyers | The bot could not reach them | Send the message shown there yourself. |

The order code is the date in India (ddmmyyyy) followed by the order number, written in hexadecimal. Order 101 on 27 December 2026 is 27122026101, so its code is `650994675`. The code only names an order. The link to an order page is long and random, because the code can be guessed.

The website cannot see your bank account. That is why you confirm each payment yourself.

## Custom orders

People open "Custom order" in the menu, or "Want it in another colour or size?" on a piece. They choose what it is, describe it, add up to four photos and leave a phone number.

| Under Today | What to do |
| --- | --- |
| Needs your price | Open it, fill in what you will make, the price, the first payment and the date. If you cannot make it, close it. |
| They suggest a price | The buyer named their own price once. Agree to it, keep yours as the last price, or give a new one. |
| Waiting for their yes | Nothing. The buyer presses yes on their page. If they said yes to you directly, press the button for that. |
| Waiting for payment, Check this payment | The same as for any other order, but for the first payment only. |
| Making and packing | When it is ready, press "Ask for the other" amount. Send it after the rest is paid. |

- A price is good for 7 days. Changing it asks the buyer for a new yes. Once a payment is on its way, the price stays.
- Closing a request also deletes the buyer's photos.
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
| `src/account.tsx` | The buyer's account: orders, saved pieces, drafts |
| `src/layout.tsx` | Header, menu, footer and form fields shared by the shop pages |
| `src/admin.tsx` | Admin pages |
| `src/orders.ts` | Prices, stock, holds and the steps of an order |
| `src/pay.ts` | UPI links and codes, reference numbers, payments and refunds |
| `src/words.ts` | What the buyer reads at each step, on the page and in messages |
| `src/bot.ts` | The Telegram bot |
| `src/requests.ts` | Custom orders: saving ideas and photos, prices, bargaining, drafts |
| `src/photos.ts` | Saving, reading and deleting photos in Supabase |
| `src/auth.ts` | Admin sign-in, and Google sign-in for buyers |
| `src/lib.ts` | Types, settings and small helpers |
| `public/` | Styles, browser scripts, fonts, logo, sample art |
| `migrations/` | Database tables |
| `seed/samples.mjs` | The sample pieces |
| `scripts/art/` | Code that draws the sample pictures: crochet, paintings and decor |
| `reports/`, `research_notes/` | The buyer and design research behind the shop |

- `npm run check` checks the types.
- `npm test` runs the whole shop against a temporary database.
- `npm run art` redraws the hero flowers and the sample pictures. Add names to redraw only those: `npm run art -- tulips lantern`.

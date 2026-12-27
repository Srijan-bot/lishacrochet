# Make Telegram feel like a checkout

Build a complete shop that hands over to Telegram at the last step, not a catalogue with a chat link. The bag, fixed total, order number and order status should live on the website; Telegram should carry only the conversation and payment. That gives buyers the usual signs of a real purchase and protects Lisha: **a pre-filled Telegram message never reaches her unless the buyer presses Send** ([Telegram](https://core.telegram.org/api/links)), and **India blocked Telegram from 16 to 22 June 2026** ([The News Minute](https://www.thenewsminute.com/news/telegram-restored-on-play-store-in-india-after-week-long-block)). The clearest Indian evidence, from one crochet-flower brand, points to gift buyers aged 18-34 and an average order of ₹700-800 ([Startup Pedia](https://startuppedia.in/young-entrepreneur/this-20-yo-introverted-ludhiana-girl-built-a-528-crore-biz-in-2-years-through-handicraft-crochet-flower-sale-now-empowering-300-women-11149660)). So the tone should be plain, personal and about the recipient, while paintings need their own story: only one exists. Cloudflare's free tier covers a small shop if photos are shrunk on Lisha's phone before upload. The research found no public figure for buyers lost between a website and a chat app, so the shop must count that itself.

*Reading note: links marked † were read only as search extracts. Statements without a link are design judgement. Baymard studies mostly US shoppers and large Western retailers, so its figures show direction only.*

## Crochet sells as a gift, paintings sell as the only one

That brand, [Floreal](https://startuppedia.in/young-entrepreneur/this-20-yo-introverted-ludhiana-girl-built-a-528-crore-biz-in-2-years-through-handicraft-crochet-flower-sale-now-empowering-300-women-11149660) in Ludhiana, sells to students, young couples and newlyweds and puts a personalised note in every order. It is one founder's account, but it matches the academic evidence. In experiments, many people would pay **up to 17% more for handmade**, even when they did not know the maker ([EurekAlert](https://www.eurekalert.org/news-releases/504584)). The lift appears for gifts to loved ones, not for distant recipients ([TUM](https://mediatum.ub.tum.de/1243919)†). Neither Indian buyers nor crochet were tested, so treat 17% as a ceiling.

Paintings work differently. When people were told that one of two matching paintings was a copy, they rated the original especially high and the copy especially low ([BPS](https://www.bps.org.uk/research-digest/psychology-behind-appeal-original-artwork)). Two Indian listings show the same gap: a hand-painted 8x8 inch canvas at **₹1,700** ([Fizdi](https://fizdi.com/buddha-art_3512_69775-handpainted-art-painting-7in-x-8in)) and a small canvas print at **₹560** ([Magicdecor](https://magicdecor.in/collections/little-canvas-paintings/)). Put "Original, hand-painted, not a print" beside every painting's price. A sensible ladder is small crochet under ₹500, bouquets and plushies at ₹700-1,200, and originals from about ₹1,500.

Avoid fake pressure. In several experiments, countdown clocks never beat the same offer without one ([Wharton](https://knowledge.wharton.upenn.edu/article/why-online-shoppers-arent-falling-for-exploding-deals/)), and India's 2023 guidelines ban false urgency ([Mondaq](https://www.mondaq.com/article/1844140/ccpas-guidelines-on-dark-patterns-an-overview)†). This copy is untested and its numbers are illustrative.

| Moment | Say | Avoid |
|---|---|---|
| Crochet | "Tulips that stay. Crocheted by Lisha in about 3 hours." | "Made with love" on every item |
| Painting | "One painting. When it sells, it's gone." | "Only 2 left!" |
| Priced piece | "Add to bag" | "Enquire now" |
| Custom or sold piece | "Ask Lisha for something similar" | A dead "Sold out" page |
| Festival | "Order by 12 Aug for Rakhi" | Countdown clock |
| No reviews yet | "New shop. See how each piece is made." | Invented reviews |

## The purchase should feel complete before Telegram opens

Among US shoppers who abandoned an order, 40% blamed extra costs, 18% a forced account and 12% a hidden total ([Baymard](https://baymard.com/lists/cart-abandonment-rate)). So charge flat delivery, which makes the total final on the website, and never ask for an account. The average checkout has 11.3 fields when most sites need 8 ([Baymard](https://baymard.com/research-articles/checkout-flow-average-form-fields)). **This shop needs five**: name, phone, PIN code, address and an optional gift note.

The handover should take two taps. "Place order" saves the order in the shop's database and opens an order page. "Send to Lisha on Telegram" then opens the chat with this message ready:

```
Hi Lisha, this is my order LC-7K4M
1 x Tulip bouquet, pink: Rs 799
1 x Painting no. 12: Rs 1,700
Delivery: Rs 80
Total: Rs 2,579
<private order link>
```

Write "Rs", not "₹". In a direct test on 27 December, Telegram's link page accepted 4,000 encoded characters and rejected 4,100, and each ₹ or Hindi letter uses nine ([test page](https://t.me/smstelegram?text=test)). Link to a person or a bot, because the page for a channel dropped the text ([test page](https://t.me/telegram?text=test)). Leave the phone number and address out. Put a long random token in the private link, since a short order code can be guessed.

The order page replaces the email receipt. Baymard advises a summary and an arrival date, and saw mobile users afraid to close the page before an email came ([summary](https://baymard.com/blog/order-confirmation-page), [mobile](https://baymard.com/mcommerce-usability/benchmark/mobile-page-types/receipt)). It must also be honest. Before sending, it reads "Order LC-7K4M is saved. One step left: press Send in Telegram. No payment yet." Once Lisha marks it received, it reads "Lisha has your order," then moves through Confirmed, Paid, Making, Shipped and Delivered.

Three fallbacks stay visible: "Open Telegram again", "Copy order message" and Lisha's @username. Buyers without the app land on a web page, and an iPhone fault that dropped pre-filled text from share links was only marked fixed in version 12.7.0 ([Telegram bug tracker](https://bugs.telegram.org/c/36268)). Desktop buyers get a QR code.

One-off pieces need a hold. Reserve a painting for 24 hours once an order is saved, say so, and let Lisha release it early.

## Seven screens, each with one job

| Screen | Job | What it must show |
|---|---|---|
| Home | Prove the range | One real photo and promise, then Crochet, Paintings, Custom, ready-to-ship pieces, how ordering works, and Lisha. No auto-rotating banners ([Baymard](https://baymard.com/research-articles/ecommerce-navigation-best-practice)) |
| Shop | Narrow quickly | Two columns, price always visible, one-tap filters such as Ready to ship, Under ₹500, For her |
| Product | Remove doubt | 5-7 photos including one in hand. **42% of users judge size from photos, yet 37% of sites show no scale** ([Baymard](https://baymard.com/blog/current-state-ecommerce-product-page-ux)). Then cm and inches, material, making time, delivery cost and return terms |
| Bag and details | Commit calmly | A full page with an itemised total, five fields, and "You pay only after Lisha confirms" |
| Order page | Confirm | Order number, photos, total, status, next step |
| Custom request | Start a brief | At most three questions: colour, size or name, date needed |
| Admin | Say what to do next | Orders first with one next-step button each, then Products, home-page editing and Customers (past orders, total spent, notes, follow-up date) |

Return terms matter because 60% of users look for them on the product page ([Baymard](https://baymard.com/blog/current-state-ecommerce-product-page-ux)). Vendor tests of sticky buy bars disagree ([+9% orders](https://zipify.com/mobile-sticky-button-split-test-results/)†, [2.9% less revenue per visitor](https://convertibles.dev/blogs/optimization/does-sticky-add-to-cart-increase-conversions)†), so show one only after the main button scrolls away. Make main buttons 56px tall and keep text contrast at least 4.5:1 ([W3C](https://www.w3.org/WAI/WCAG22/quickref/)).

Use one strong colour from Lisha's own yarn or paint on a near-white ground. Ceramics shop Studio Arhoj uses plain black on white ([site](https://arhoj.com)) and illustrator Lisa Congdon a single blue ([site](https://www.lisacongdon.com)); both let the work supply the colour. Avoid purple gradients and rows of rounded icon cards, which one studio lists as template tells ([925 Studios](https://www.925studios.co/blog/ai-slop-design-tells)). Cream with terracotta is reported as the next cliché ([Capital & Compute](https://capitalandcompute.net/blog/fix-ai-slop-design/)†). The logo can carry one memorable idea: a stitched line that becomes a brush stroke. Never crop a painting.

## Telegram brings risks the shop must absorb

India has logged **more than 688,000 complaints since 2023 naming Telegram as a fraud channel**, and WhatsApp has over 500 million Indian users against Telegram's 150 million-plus ([Reuters via The Star](https://www.thestar.com.my/tech/tech-news/2026/06/23/india-039proactively-monitoring039-telegram-over-concerns-about-illegal-content-government-report-shows)). Reduce the doubt by naming the one official @username, showing Lisha's face and city, sending a photo of the finished piece before dispatch, and stating that payment details come only from that chat.

Payment is the other hurdle. On Indian brand websites, UPI has only just passed cash on delivery, at **45.6% of orders against 43.9%** ([IBEF](https://www.ibef.org/news/upi-overtakes-cash-on-delivery-on-india-s-d2c-websites-for-first-time)). Asking for UPI only after Lisha replies is a fair middle course, with part-payment on custom work.

The phone number is the backup if Telegram is blocked again. Add an admin switch that changes the order page to "Saved. Lisha will contact you by phone." From 1 January 2027, messaging apps must suspend accounts whose Indian SIM is not active in the phone ([BestMediaInfo](https://bestmediainfo.com/mediainfo/mediainfo-digital/messaging-apps-given-till-december-31-to-link-accounts-to-active-sims-rule-applies-from-january-1-2027-12753026)), so register the shop's account on a SIM Lisha keeps in hers.

Launch without a bot, which cannot message a buyer first ([Telegram](https://core.telegram.org/bots)) and is a second system to maintain. Later, a bot link carrying the order code can mark orders received automatically ([Telegram](https://core.telegram.org/bots/features)).

New e-commerce rules also start on 1 January 2027. They require a legal name, address and grievance contact, and discounts must show the lowest price of the previous 30 days ([India Briefing](https://www.india-briefing.com/news/india-ecommerce-amendment-rules-2026-key-changes-47308.html/)). Whether they bind a one-person shop is unclear. Check the notified text, publish contact details and skip "was" prices.

## Cloudflare's free tier fits if phones do the heavy work

Use one Worker (Cloudflare's server program) with D1 for data and R2 for photos. Fixed files are free and unlimited ([Cloudflare](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)), while the Worker gets **100,000 requests a day and 10 milliseconds of processing per request** ([Cloudflare](https://developers.cloudflare.com/workers/platform/limits/)). At 30 photos a visit, all served through the Worker, that is about 3,300 visits a day; browser caching stretches it.

The 10-millisecond limit settles two choices. Resize photos in Lisha's browser at upload, to 400, 800 and 1,200px. Do not build a normal password login: hashing one properly took about 61 milliseconds in our laptop test. Use a long random key and a signed cookie, or Cloudflare Access.

D1 allows 5 million rows read and 100,000 written a day, then returns errors until midnight UTC, or 5:30 am in India ([Cloudflare](https://developers.cloudflare.com/d1/platform/pricing/)). R2 includes 10 GB with free downloads ([Cloudflare](https://developers.cloudflare.com/r2/pricing/)). To stop two people buying one painting, save each order as a single batch with a rule that stock cannot fall below zero. A broken rule cancels the whole batch; an update that matches nothing does not ([Cloudflare](https://developers.cloudflare.com/d1/worker-api/d1-database/)).

Build product pages on the server so links shared in chats show the photo and price. Keep the first view under 500KB: 57% of mobile home pages up to 1MB pass Google's speed tests, against 30% at 5MB or more ([Web Almanac](https://almanac.httparchive.org/en/2025/page-weight)). Still unconfirmed: whether R2 asks for a payment card and whether login rate limiting works on the free plan.

## Conclusion

The Telegram-only rule limits the design less than it seems, provided Telegram is never the only record of an order. The number to watch is the share of saved orders that reach "Received". If more than a third of the first 30 orders never arrive, add the bot or phone follow-up before spending on advertising.

Lisha should settle four things before the build, because they appear on almost every screen: a flat delivery charge, a return and damage policy, a reply time she can keep, and whether to offer cash on delivery.

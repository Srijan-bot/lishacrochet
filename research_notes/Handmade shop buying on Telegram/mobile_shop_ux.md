# Mobile shop UX for a small handmade crochet and painting catalogue

*Checked 27 Dec 2026. Baymard's benchmarks cover large US/European retailers, not Indian micro-shops: treat them as direction, not forecasts. (S) = read only as a search extract, page not opened.*

## 1. Mobile patterns: home, list, product, bag, checkout

### Takeaway
Show the range early with static category sections, use big stable tap targets, signpost hidden photos, and ask for about five fields with no account.

### Cited Findings
**Home and navigation**
- 65% of mobile sites rate "mediocre" to "poor" on home and navigation. Static featured-category sections tested well; mobile carousels should not autorotate — [Baymard, Oct 2026](https://baymard.com/research-articles/ecommerce-navigation-best-practice)
- Show at least 40% of product types on the home page; narrow selections mislead people about the range — [Baymard](https://baymard.com/blog/ecommerce-ux-best-practices)
- Make product categories first-level menu items (22% of mobile sites don't). Use filters, not categories, for shared attributes — [Baymard](https://baymard.com/research-articles/ecommerce-navigation-best-practice)

**Product list**
- Offer "View all" at each level and show removable applied-filter chips. Combine variations into one card (42% of sites don't) — [Baymard, Jul 2026](https://baymard.com/blog/mobile-ux-ecommerce)

**Gallery**
- 75% of mobile sites use dots. Hidden thumbnails need a signpost: a cut-off last thumbnail or "+3" both work on mobile — [Baymard, Jun 2026](https://baymard.com/blog/truncating-product-gallery-thumbnails)
- Provide at least 3–5 images per product — [Baymard](https://baymard.com/blog/ecommerce-ux-best-practices)

**Buy button**
- Give the add button a style used nowhere else. If sticky, surround it with white space and "don't use a full-width button" (device not specified) — [Baymard](https://baymard.com/blog/ecommerce-ux-best-practices)
- Sticky-bar evidence is vendor-run and mixed: +9% orders in one test — [Zipify](https://zipify.com/mobile-sticky-button-split-test-results/) (S); −2.9% revenue per visitor in another — [Convertibles](https://convertibles.dev/blogs/optimization/does-sticky-add-to-cart-increase-conversions) (S)

**Sheets, reach, targets**
- Bottom sheets: short tasks only, visible Close button, support Back, never stack, never replace product pages. The claim that they improve reach is "largely incorrect"; mid-screen is easiest to reach — [NN/g, 2023](https://www.nngroup.com/articles/bottom-sheet/)
- Tap targets: at least 1cm × 1cm physical size, larger for primary actions — [NN/g](https://www.nngroup.com/articles/touch-target-size/) (S)

**Bag and checkout**
- Put a contrasting bag icon at top right, not text only — [Baymard](https://baymard.com/blog/ecommerce-ux-best-practices)
- Average checkout: 11.3 fields; most sites need 8. 17% abandoned over complexity. Use one Name field (42% typed their full name into "First name"), and hide Address Line 2 (30% paused there) and coupon codes behind links — [Baymard, 2024](https://baymard.com/research-articles/checkout-flow-average-form-fields)
- 18% of US shoppers abandoned because an account was required — [Baymard](https://baymard.com/blog/checkout-flow-ux-optimization) (S)
- Extra costs are the top abandonment reason (40%) — [Baymard](https://baymard.com/blog/cart-abandonment-rate) (S)

### Inferences
- **Home order:** one real product photo with a one-line promise and Shop button → Crochet / Paintings / Custom → new or ready-to-ship pieces → how ordering on Telegram works in three steps → maker → feedback.
- **List:** two-column grid, one-tap chips (All, Crochet, Paintings, Ready to ship, Under ₹X), price always visible.
- **Buy bar:** show it only after the main button scrolls away. Price left, inset button right.
- **Target size:** 1cm is roughly 60 CSS px on typical phones. Use 56px primary buttons, 48px others, 8px+ gaps.
- **Form:** name, phone or Telegram username, PIN code, address, optional note. Auto-fill city and state from PIN.
- **Bag:** a full page is safer than a sheet once it holds notes and custom options. A small "Added – View bag" sheet is fine.
- State shipping cost and how payment works **before** the hand-off.

### Gaps
- No public Baymard or NN/g test of handing a bag to a chat app. Test it.

## 2. Product-page content for handmade goods and art

### Takeaway
Show scale first (sourced). Then, by inference: dimensions, material, making time, care, one-of-a-kind status and framing.

### Cited Findings
- 42% of users judge size from images, yet 37% of sites give no in-scale image — [Baymard, Mar 2026](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- 67% of sites omit total cost near the buy section; 78% omit gifting details there — [Baymard](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- 60% look for the return policy on the product page; 15% abandoned an order over an unsatisfactory one — [Baymard](https://baymard.com/blog/current-state-ecommerce-product-page-ux)
- Etsy advises 2,000px+ photos — [Etsy Help](https://help.etsy.com/hc/en-us/articles/115015663347-Requirements-and-Best-Practices-for-Images-in-Your-Etsy-Shop) (S) — plus a size-and-scale shot — [Etsy](https://www.etsy.com/dk-en/seller-handbook/article/7-essential-types-of-product-photos/22504064051) (S)
- Real listings: Studio Arhoj's cup has 15 photos, "No two cups are alike", 10 × 8cm, 380ml and a care line — [feed](https://arhoj.com/products.json?limit=4). Partnership Editions gives medium, cm size, year, frame and glass type, with 6 photos — [feed](https://partnershipeditions.com/products.json?limit=4). Lisa Congdon gives edition size, signing, paper weight and size — [feed](https://www.lisacongdon.com/products.json?limit=4)

### Inferences
- **Photo set (5–7):** hero; in hand or on a person; stitch or brush detail; back or edge; in a room or in use; packaging; making shot.
- **Facts strip under price:** size in cm *and* inches · material · "Ready to ship" or "Made in X days" · "One of one" or "Made to order".
- **Crochet:** yarn, stuffing, wash method, colour choice, small parts. Do not claim child or choking safety without testing.
- **Painting:** medium, surface, signed, framed or unframed, hanging hardware, "colours vary slightly by screen".
- **Custom:** ask at most three questions (colour, size or name, date needed) and offer a reference photo in Telegram.
- Keep sold one-offs visible, with "ask for something similar".

### Gaps
- No quantitative study found ranking these attributes for handmade buyers.

## 3. Visual design: what admired shops do, and what looks templated

### Takeaway
Good independent shops commit to one idea and let the work carry the colour. Purple gradients are the known template look; cream, serif and terracotta is reported as its replacement.

### Cited Findings
*Read from live page code and product feeds, not visual review.*

- **Studio Arhoj** (ceramics): one DIN typeface, black on white. Categories first, then "The Latest". One-offs are numbered: "Misfit Flute 103" — [site](https://arhoj.com)
- **Lisa Congdon** (illustrator): one saturated blue (#0000ff) for text, links and borders on white — [site](https://www.lisacongdon.com)
- **Partnership Editions** (art): light condensed serif, brown-black on layered creams with muted green and rust; browses by named artist — [site](https://partnershipeditions.com)
- **Nicobar** (India): white ground, slate text, geometric sans with a serif headline face, 4:5 photos, seasonal edits, "What's the occasion?" — [site](https://www.nicobar.com)
- **Emily Jeffords** (painter): "Welcome to the studio" and process sections. HTML alone is about 6.7MB, far too heavy — [site](https://www.emilyjeffords.com)
- **Himalayan Blooms** (Indian crochet): strong range, but keyword-stuffed titles separated by pipes and spreadsheet code in descriptions — [feed](https://www.himalayanblooms.com/products.json?limit=4)
- Reported template tells: default Inter, indigo-purple gradients, three rounded cards with thin icons, vague headlines — [925 Studios](https://www.925studios.co/blog/ai-slop-design-tells). Cream with terracotta is reported as the second wave — [Capital & Compute](https://capitalandcompute.net/blog/fix-ai-slop-design/) (S). Both are opinion.

### Inferences
- Take colour from Lisha's yarn and paint: one saturated signature colour, dark ink, near-white ground.
- Build the memorable element from the craft itself: a stitch line that becomes a brush stroke, used sparingly.
- One characterful display face, one plain text face, 16px+ body.
- One photo ratio (4:5), one light setup; plain titles. Never crop paintings.
- Avoid stock photos, AI product images, fake countdowns, invented reviews.

### Gaps
- Layout and photography were not visually inspected; view these sites on a phone first.

## 4. Core Web Vitals and images

### Takeaway
Target LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at the 75th percentile, and keep pages under 1MB.

### Cited Findings
- Thresholds — [web.dev](https://web.dev/articles/vitals)
- 57% of mobile home pages up to 1MB pass, against 30% at 5MB+ — [Web Almanac 2025](https://almanac.httparchive.org/en/2025/page-weight)
- Never lazy-load the LCP image; give it `fetchpriority="high"`; serve AVIF/WebP, ideally from the same origin — [web.dev, 2025](https://web.dev/articles/optimize-lcp)
- India's operators differ widely: about 115 Mbps (Jio), 84 (Airtel), 29 (Vodafone Idea), Q1 2026 — [TelecomTalk](https://telecomtalk.info/jio-leads-mobile-speeds-india-speedgeo-q12026/1006590/) (S; averages, not 4G-only)

### Inferences
- Budget: first view ≤500KB; hero ≤120KB; card image ≤40KB; JavaScript ≤80KB; two font files maximum.
- Store the R2 original plus 400, 800 and 1,200px versions, resized at upload in the admin browser. Use `srcset`, fixed width and height, and lazy loading below the fold.
- Test on a cheap Android phone with Slow 4G throttling.

### Gaps
- No India-only Core Web Vitals or 4G-only 2026 speed figure found.

## 5. Accessibility (WCAG 2.2)

### Takeaway
Meet AA; exceed its 24px target minimum.

### Cited Findings
- Contrast 4.5:1 for text; 3:1 for large text (18pt, or 14pt bold) and for controls. Reflow at 320px. Input purpose identifiable via `autocomplete` — [W3C](https://www.w3.org/WAI/WCAG22/quickref/)
- AA: targets 24×24 CSS px or equivalent spacing; focus not fully hidden by sticky bars; no drag-only actions. A: don't ask for the same information twice — [W3C](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
- Visible focus is AA, text error identification is A, and disabling interaction-triggered motion is AAA — [W3C](https://www.w3.org/WAI/WCAG22/quickref/)

### Inferences
- Honour `prefers-reduced-motion` anyway. Add `scroll-padding-bottom` equal to the buy bar. Gallery and admin photo reordering need buttons as well as swipe or drag.
- Require alt text at upload.

### Gaps
- None.

## 6. Phone-friendly order admin and CRM

### Takeaway
Build a to-do list, not an analytics dashboard: open orders first, one next action each, chat one tap away.

### Cited Findings
- Shopify's default "Unfulfilled" view excludes cancelled and refunded orders; mobile filters include status, tag and date — [Shopify](https://help.shopify.com/en/manual/fulfillment/managing-orders/viewing-orders/filtering-orders) (S)
- Shopify separates staff-only timeline comments from order notes a customer may see — [Shopify](https://help.shopify.com/en/manual/fulfillment/managing-orders/managing-order-details) (S)
- Only about two wordy columns fit legibly on a phone; let users filter rows and avoid forcing rotation — [NN/g](https://www.nngroup.com/articles/mobile-tables/) (S)

### Inferences
- **Tabs:** Orders, Products, Customers, More.
- **Order row:** thumbnail, name, total, age, status in words plus colour. Views: New, To confirm, Making, Ready, Sent, Done.
- **Order page:** one sticky next-step button; Open Telegram; copy address; private note; due date; paid / part-paid / unpaid.
- **Customer:** contact, past orders, total spent, tags, notes, follow-up date.
- **Product editor:** camera upload of several photos, autosaved drafts, duplicate product, price and stock edit from the list, preview, Undo (confirm only permanent deletes).
- **Home content editor:** fixed fields (headline, photo, featured items, announcement).

### Gaps
- No usability study found of small-seller order tools on phones; mostly inference.

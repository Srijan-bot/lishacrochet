# Telegram ordering: mechanics, hand-off and the feeling of a placed order

Checked 27 Dec 2026. "Own test" = I requested public t.me pages directly that day. No app was driven, so app behaviour needs a real-device check.

## 1. What are the exact rules for t.me links?

### Takeaway
`https://t.me/<username>?text=<draft>` is official and only pre-fills the message box; the buyer must still press Send. Keep the encoded text under about 3,500 characters.

### Cited Findings
- Syntax `t.me/<username>?text=<draft_text>`; it covers "public users, groups and channels". Text is pre-entered only "if the user can write in the chat". Clients trim it to `message_length_max` codepoints and add a space if it starts with `@` — [Telegram deep links](https://core.telegram.org/api/links)
- Bot start: `t.me/<bot>?start=<parameter>`, "up to 64 base64url characters". The Start button shows even if the user already started the bot — [Telegram deep links](https://core.telegram.org/api/links)
- Allowed characters are `A-Z a-z 0-9 _ -`. Opening `?start=airplane` and pressing Start sends the bot `/start airplane` — [Bot features](https://core.telegram.org/bots/features)
- Own test, length: t.me returned 200 at 4,000 encoded characters and 400 Bad Request at 4,100 and above. `₹` and each Devanagari character cost 9 encoded characters, so 460 rupee signs already failed — [t.me test page](https://t.me/smstelegram?text=test)
- Own test, landing page: for user and bot usernames the page button ("Send Message" / "Start Bot") carried the draft text into `tg://resolve`. For a channel, the button dropped it — [user example](https://t.me/smstelegram?text=test), [channel example](https://t.me/telegram?text=test)

Reported platform faults (community tracker):
- iOS dropped `?text` from share links when Telegram was not already running. Marked fixed in 12.7.0 — [Bug 36268](https://bugs.telegram.org/c/36268)
- Telegram Desktop gained `?text` on usernames in 4.16.6 (April 2024) — [Bug 39298](https://bugs.telegram.org/c/39298)
- Web K lost the `start` payload. Marked fixed January 2022, but later comments still report iPhone and Windows losing it on second use — [Bug 8830](https://bugs.telegram.org/c/8830)

### Inferences
- Send ASCII-heavy text: order code, items, total as "Rs 1,499", status link. Do not paste long Hindi or Malayalam notes into the link.
- Link to a person or bot, never a channel.
- Without Telegram installed, the buyer lands on a t.me web page. The shop page must therefore keep the order code, a copy button and the seller's @username visible.

### Gaps
- No official per-platform behaviour table, and no documented URL length limit.

## 2. What are the Bot API rules?

### Takeaway
A bot cannot message a buyer first. Once the buyer presses Start, it can confirm the order and alert the seller automatically.

### Cited Findings
- "Bots can't start conversations with users"; a user must message first or add the bot to a group — [Bots intro](https://core.telegram.org/bots)
- Latest version: Bot API 10.5, 22 Nov 2026 — [Bot API](https://core.telegram.org/bots/api)
- `setWebhook`: HTTPS URL; ports 443, 80, 88, 8443. `secret_token` is 1-256 characters (`A-Z a-z 0-9 _ -`), returned in header `X-Telegram-Bot-Api-Secret-Token` — [setWebhook](https://core.telegram.org/bots/api#setwebhook)
- Non-2XX responses are retried, then dropped after "a reasonable number of attempts". `getUpdates` does not work while a webhook is set — [setWebhook](https://core.telegram.org/bots/api#setwebhook)
- `sendMessage` text: 1-4096 characters after entity parsing — [sendMessage](https://core.telegram.org/bots/api#sendmessage)
- `sendPhoto`: caption 0-1024 characters; photo by file_id, public HTTP URL or upload; max 10 MB; width plus height max 10000; ratio max 20 — [sendPhoto](https://core.telegram.org/bots/api#sendphoto)
- HTML mode: escape `<`, `>`, `&`. MarkdownV2: escape `_ * [ ] ( ) ~ > # + - = | { } . !` and the backtick — [Formatting](https://core.telegram.org/bots/api#formatting-options)
- Inline buttons: `callback_data` is 1-64 bytes; URL, web_app and copy_text buttons also exist — [InlineKeyboardButton](https://core.telegram.org/bots/api#inlinekeyboardbutton)
- Limits: about one message per second per chat; 20 per minute in a group — [Bots FAQ](https://core.telegram.org/bots/faq)

### Inferences
- Use HTML mode; prices, dashes and full stops break unescaped MarkdownV2.
- Make the webhook idempotent, because retries can repeat an update.
- The seller must also press Start once before the bot can alert her.

## 3. Which option is most robust for a small seller?

### Takeaway
Save the order on the site first, then hand over a short pre-filled message to the seller's username. Add the bot later as an upgrade, not a launch requirement.

### Cited Findings
- `?text` only pre-enters text ([links](https://core.telegram.org/api/links)); a `start` payload reaches the bot as a message ([features](https://core.telegram.org/bots/features))

### Inferences (my comparison)

| Option | Strength | How it fails |
|---|---|---|
| Pre-filled text to seller | No setup; human chat; readable order | Buyer never presses Send; edits the text; site cannot tell it was sent; username change breaks links |
| Bot with order code | Site knows it arrived; instant reply; tamper-proof lookup | Buyer never presses Start; payload lost; feels robotic; seller still needs a way to reply; webhook outage |
| Both | Best coverage | Two equal buttons confuse; make one primary |

Suggested flow:
1. Save the order in D1 with a short, hard-to-guess code before opening Telegram. The admin then sees "Waiting for Telegram message" even if hand-off fails.
2. Open Telegram from a direct tap; avoid automatic redirects.
3. Keep the order page open with "Open Telegram again", "Copy order message" and the seller's @username.
4. Let the seller mark it received. When the bot exists, `/start <code>` does this automatically.
5. Treat database prices as the truth, not the message text.

## 4. What does chat-commerce evidence show, including India?

### Takeaway
Indian buyers are comfortable ordering by chat, but I found no reliable Telegram conversion or abandonment figure. Telegram has a real availability risk in India.

### Cited Findings
- Over 50% of surveyed users prefer transacting through chat journeys; 70% would message a local grocery a list to order. Survey by Meta with Bain, so sponsor-interested — [Meta 2024](https://about.fb.com/news/2024/05/genai-powered-conversational-commerce-to-fuel-business-growth-in-india/)
- Telegram had more than 150 million users in India, its largest market — [Al Jazeera, June 2026](https://www.aljazeera.com/news/2026/6/19/indian-court-rejects-appeal-over-ban-on-telegram-app). The figure matches founder Pavel Durov's claim, not an independent count — [Business Standard headline](https://www.business-standard.com/india-news/india-has-punished-over-150-mn-users-by-banning-telegram-ceo-durov-126061700156_1.html).
- **India blocked Telegram 16-22 June 2026** over exam-leak concerns, and the Delhi High Court upheld it. Message editing was to stay disabled until 30 June — [The News Minute](https://www.thenewsminute.com/news/telegram-restored-on-play-store-in-india-after-week-long-block)
- From 1 January 2027, messaging apps must suspend accounts whose Indian SIM is not active in the device; web access needs periodic re-linking — [BestMediaInfo](https://bestmediainfo.com/mediainfo/mediainfo-digital/messaging-apps-given-till-december-31-to-link-accounts-to-active-sims-rule-applies-from-january-1-2027-12753026)

### Inferences
- **Confirm before hand-off:** items, size/colour, quantity, custom note, name, city/PIN, subtotal, and what is not yet final (shipping, making time).
- **Confirm after, in chat:** availability, final total with shipping, delivery date, full address, payment.
- Collect a phone number as fallback: not everyone has a Telegram username, and a block could return. The CRM must work without Telegram.
- Offer desktop buyers a QR code.

### Gaps
- No credible abandonment rate for site-to-chat hand-off.
- No India survey found on paying before or after chat confirmation.

## 5. What makes an order feel "placed"?

### Takeaway
Show confirmation first, then a summary, a date and the next step. Say honestly that one action remains until the Telegram message is sent.

### Cited Findings
- Always show an order summary, expected arrival date and a note that confirmation was emailed — [Baymard](https://baymard.com/blog/order-confirmation-page)
- Commonly observed on mobile: users "not daring to close the page" before a confirmation email arrives — [Baymard mobile](https://baymard.com/mcommerce-usability/benchmark/mobile-page-types/receipt)
- Baymard calls the page "too often a dead end"; care guides can raise confidence and lower cancellations — [Baymard](https://baymard.com/blog/order-confirmation-page)

### Inferences
- With no email here, the order page and the seller's reply do the email's job. Give the page a permanent private link and include it in the Telegram message.
- Two honest states:
  - Before sending: "Order LC-7K4M is saved. One step left: press Send in Telegram."
  - After receipt: "Lisha has your order."
- Page contents: order number, photos, itemised total, "No payment yet", a three-step timeline (Lisha confirms, you pay, she makes and ships) and a reply-time promise the seller can keep.
- State the only official @username and say payment details come only from that chat, to blunt impersonators.
- Status labels: Saved, Received, Confirmed, Paid, Making, Shipped, Delivered.

### Gaps
- Baymard's detailed guidelines are paywalled. It covers normal checkouts, not chat hand-offs.

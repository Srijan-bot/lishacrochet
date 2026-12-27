-- UPI payments checked by hand, order news from the Telegram bot, and buyer accounts.

-- Someone who signed in with Google. Buying never needs one.
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  -- Google's own number for this person. It never changes, unlike an email address.
  google TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  -- The Telegram chat that gets news of all their orders.
  chat TEXT NOT NULL DEFAULT '',
  -- A one-time word that connects that chat. Empty once used.
  link TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- The order code: the date in India as ddmmyyyy, then the order number, read as one number and written in hexadecimal.
-- It is easy to guess, so it only names an order. It never opens one.
ALTER TABLE orders ADD COLUMN code TEXT GENERATED ALWAYS AS (
  printf('%X', CAST(strftime('%d%m%Y', created_at, '+330 minutes') || id AS INTEGER))
) VIRTUAL;
CREATE UNIQUE INDEX orders_code ON orders (code);
ALTER TABLE orders ADD COLUMN account_id INTEGER REFERENCES accounts (id) ON DELETE SET NULL;
CREATE INDEX orders_account ON orders (account_id);
ALTER TABLE orders ADD COLUMN address TEXT NOT NULL DEFAULT '';
-- The one Telegram chat that follows this order. The first to press START keeps it.
ALTER TABLE orders ADD COLUMN chat TEXT NOT NULL DEFAULT '';
CREATE INDEX orders_chat ON orders (chat);
ALTER TABLE orders ADD COLUMN courier TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN tracking_url TEXT NOT NULL DEFAULT '';
-- When Lisha asked for the rest of a custom order's price.
ALTER TABLE orders ADD COLUMN rest_at TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN refunded INTEGER NOT NULL DEFAULT 0 CHECK (refunded >= 0);
-- The last news the buyer still has to hear, because Telegram did not deliver it. Empty when they know.
ALTER TABLE orders ADD COLUMN untold TEXT NOT NULL DEFAULT '';

-- One row each time a buyer says "I have paid", or Lisha finds money in her bank.
CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  -- The 12-digit UPI reference number. Empty when Lisha found the money without one.
  ref TEXT NOT NULL DEFAULT '',
  -- What was asked for, then what Lisha saw in her bank.
  amount INTEGER NOT NULL,
  received INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('claimed', 'received', 'missing')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX payments_order ON payments (order_id, id);
-- One payment pays for one order, and an order waits for one check at a time.
CREATE UNIQUE INDEX payments_ref ON payments (ref) WHERE ref != '' AND status != 'missing';
CREATE UNIQUE INDEX payments_open ON payments (order_id) WHERE status = 'claimed';

-- The price a buyer suggests for a custom piece. 0 means none is waiting for an answer.
ALTER TABLE requests ADD COLUMN counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0);
ALTER TABLE requests ADD COLUMN counter_note TEXT NOT NULL DEFAULT '';
-- 1 when Lisha's price is her last one.
ALTER TABLE requests ADD COLUMN final INTEGER NOT NULL DEFAULT 0;

CREATE TABLE wishes (
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (account_id, product_id)
) WITHOUT ROWID;
CREATE INDEX wishes_product ON wishes (product_id);

-- Custom ideas that are not sent yet.
CREATE TABLE drafts (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  -- The form's answers as JSON, and the slug of the piece they started from.
  idea TEXT NOT NULL,
  like_slug TEXT NOT NULL DEFAULT '',
  photos TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);
CREATE INDEX drafts_account ON drafts (account_id);

-- The old standard text promised payment details in a Telegram chat. Lisha's own words stay.
DELETE FROM settings WHERE key = 'pay_text' AND value = 'You pay nothing on this website. Once I confirm your order, I share the payment details in our Telegram chat.';

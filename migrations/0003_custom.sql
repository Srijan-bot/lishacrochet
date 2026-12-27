-- A custom order is a normal order with one row here: what the buyer asked for, and the price Lisha offered.
CREATE TABLE requests (
  order_id INTEGER PRIMARY KEY REFERENCES orders (id) ON DELETE CASCADE,
  craft TEXT NOT NULL CHECK (craft IN ('crochet', 'painting', 'decor', 'other')),
  idea TEXT NOT NULL,
  -- The piece in the shop they want something like. The title stays when the piece is deleted.
  like_id INTEGER REFERENCES products (id) ON DELETE SET NULL,
  like_title TEXT NOT NULL DEFAULT '',
  size TEXT NOT NULL DEFAULT '',
  colours TEXT NOT NULL DEFAULT '',
  budget TEXT NOT NULL DEFAULT '',
  -- The buyer's own pictures, as a JSON list.
  photos TEXT NOT NULL DEFAULT '[]',
  -- Lisha's offer. The price is the order's subtotal.
  includes TEXT NOT NULL DEFAULT '',
  advance INTEGER NOT NULL DEFAULT 0 CHECK (advance >= 0),
  ready_by TEXT NOT NULL DEFAULT '',
  quoted_at TEXT NOT NULL DEFAULT '',
  -- Set when the buyer says yes, and cleared when the offer changes.
  agreed_at TEXT NOT NULL DEFAULT ''
);

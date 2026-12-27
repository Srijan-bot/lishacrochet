-- Prices are whole rupees. Times are ISO 8601 UTC strings.

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  craft TEXT NOT NULL CHECK (craft IN ('crochet', 'painting')),
  price INTEGER NOT NULL CHECK (price > 0),
  -- one: only one exists. stock: several ready. made: crocheted or painted after the order.
  kind TEXT NOT NULL CHECK (kind IN ('one', 'stock', 'made')),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  days INTEGER NOT NULL DEFAULT 3 CHECK (days >= 0),
  hours REAL,
  size TEXT NOT NULL DEFAULT '',
  materials TEXT NOT NULL DEFAULT '',
  care TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  option_name TEXT NOT NULL DEFAULT '',
  option_values TEXT NOT NULL DEFAULT '',
  live INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE product_images (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  src TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX product_images_product ON product_images (product_id, sort);

CREATE TABLE occasions (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE product_occasions (
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  occasion_id INTEGER NOT NULL REFERENCES occasions (id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, occasion_id)
) WITHOUT ROWID;

CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  telegram TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  follow_up_on TEXT NOT NULL DEFAULT '',
  follow_up_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX customers_follow_up ON customers (follow_up_on);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'talking', 'confirmed', 'making', 'sent', 'delivered', 'cancelled')),
  name TEXT NOT NULL,
  pincode TEXT NOT NULL,
  needed_by TEXT NOT NULL DEFAULT '',
  gift INTEGER NOT NULL DEFAULT 0,
  gift_note TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  subtotal INTEGER NOT NULL,
  delivery INTEGER NOT NULL,
  total INTEGER GENERATED ALWAYS AS (subtotal + delivery) VIRTUAL,
  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid >= 0),
  tracking TEXT NOT NULL DEFAULT '',
  -- Pieces stay held for this order until this time, unless the order is confirmed.
  hold_until TEXT NOT NULL,
  -- 1 once the buyer says they pressed Send.
  buyer_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX orders_status ON orders (status, id);
CREATE INDEX orders_customer ON orders (customer_id);
-- Order numbers start at 101.
INSERT INTO sqlite_sequence (name, seq) VALUES ('orders', 100);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products (id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  choice TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0)
);
CREATE INDEX order_items_order ON order_items (order_id);
CREATE INDEX order_items_product ON order_items (product_id);

-- Timeline. Rows with shared = 1 also show on the buyer's order page.
CREATE TABLE order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  shared INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX order_events_order ON order_events (order_id, id);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

-- What a buyer can still order: stock minus pieces held by open orders.
-- Confirming an order takes its pieces out of products.stock, so later stages hold nothing here.
CREATE VIEW shelf AS
-- It starts from the few open orders, so shop pages do not read every past sale.
SELECT p.*,
  CASE WHEN p.kind = 'made' THEN 99 ELSE p.stock - COALESCE(h.qty, 0) END AS available,
  COALESCE((SELECT src FROM product_images m WHERE m.product_id = p.id ORDER BY m.sort, m.id LIMIT 1), '') AS image
FROM products p LEFT JOIN (
  SELECT i.product_id, SUM(i.qty) AS qty FROM orders o JOIN order_items i ON i.order_id = o.id
  WHERE o.status IN ('new', 'talking') AND o.hold_until > strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
  GROUP BY i.product_id
) h ON h.product_id = p.id;

INSERT INTO occasions (slug, name, sort) VALUES
  ('birthday', 'Birthday', 1),
  ('for-her', 'For her', 2),
  ('new-baby', 'New baby', 3),
  ('new-home', 'New home', 4),
  ('just-because', 'Just because', 5);

-- Adds a third craft: decor, for painted bottles, pots, plates and other things.
-- The column is swapped instead of rebuilding the table, because dropping the table would also delete photos and occasions.
DROP VIEW shelf;
ALTER TABLE products ADD COLUMN craft2 TEXT NOT NULL DEFAULT 'crochet' CHECK (craft2 IN ('crochet', 'painting', 'decor'));
UPDATE products SET craft2 = craft;
ALTER TABLE products DROP COLUMN craft;
ALTER TABLE products RENAME COLUMN craft2 TO craft;

-- The same view as in 0001.
CREATE VIEW shelf AS
SELECT p.*,
  CASE WHEN p.kind = 'made' THEN 99 ELSE p.stock - COALESCE(h.qty, 0) END AS available,
  COALESCE((SELECT src FROM product_images m WHERE m.product_id = p.id ORDER BY m.sort, m.id LIMIT 1), '') AS image
FROM products p LEFT JOIN (
  SELECT i.product_id, SUM(i.qty) AS qty FROM orders o JOIN order_items i ON i.order_id = o.id
  WHERE o.status IN ('new', 'talking') AND o.hold_until > strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
  GROUP BY i.product_id
) h ON h.product_id = p.id;

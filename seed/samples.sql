-- Sample pieces for trying the shop. Every one is marked "Sample".
-- Remove them in the admin: Pieces, then "Remove the sample pieces".
INSERT INTO products (slug, title, craft, price, kind, stock, days, hours, size, materials, care, description, option_name, option_values, live, featured, sample) VALUES
  ('tulips-that-stay', 'Tulips that stay', 'crochet', 899, 'made', 0, 5, 6, '32 cm tall (12.5 in)', 'Cotton yarn, wire stems', 'Dust with a soft dry brush', 'Five crocheted tulips tied with a marigold ribbon. They need no water, and they look the same next spring.

Good for a desk, a bedside, or someone who always forgets to water things.', 'Colours', 'Mixed, All pink, All yellow', 1, 1, 1),
  ('bunny-in-stripes', 'Bunny in stripes', 'crochet', 749, 'stock', 3, 2, 7, '24 cm tall (9.5 in)', 'Cotton yarn, fibre filling', 'Wipe with a damp cloth', 'A soft bunny in a striped jumper that does not come off. The ears fold down for hugging.', '', '', 1, 1, 1),
  ('granny-square-tote', 'Granny square tote', 'crochet', 1299, 'made', 0, 8, 14, '34 x 34 cm (13 x 13 in)', 'Cotton yarn, cotton lining', 'Hand wash cold, dry flat', 'Nine squares, no two joined in the same order. It is lined, so your keys stay inside.', '', '', 1, 0, 1),
  ('mushroom-key-friend', 'Mushroom key friend', 'crochet', 249, 'stock', 8, 2, 1.5, '7 cm tall (3 in)', 'Cotton yarn, metal ring', 'Wipe with a damp cloth', 'Small enough for a school bag, easy to find at the bottom of a big one.', '', '', 1, 0, 1),
  ('daisy-coasters', 'Daisy coasters, set of four', 'crochet', 449, 'stock', 4, 2, 4, '12 cm across (4.7 in)', 'Cotton yarn', 'Hand wash cold, dry flat', 'Four daisies for four cups of tea. Thick enough to protect a wooden table.', '', '', 1, 0, 1),
  ('little-yellow-chick', 'Little yellow chick', 'crochet', 499, 'stock', 2, 2, 4, '14 cm tall (5.5 in)', 'Cotton yarn, fibre filling', 'Wipe with a damp cloth', 'Round, soft and a bit surprised to see you.', '', '', 1, 0, 1),
  ('evening-at-the-lake', 'Evening at the lake', 'painting', 1700, 'one', 1, 3, 9, '20 x 25 cm (8 x 10 in)', 'Acrylic on stretched canvas, signed on the back', 'Keep out of direct sun', 'The ten minutes when the water turns pink. Unframed and ready to hang.', '', '', 1, 1, 1),
  ('marigold-field', 'Marigold field', 'painting', 1900, 'one', 1, 3, 11, '20 x 25 cm (8 x 10 in)', 'Acrylic on stretched canvas, signed on the back', 'Keep out of direct sun', 'Row after row of marigolds under a clear sky. The paint is thick enough to feel.', '', '', 1, 0, 1),
  ('two-mangoes', 'Two mangoes', 'painting', 1500, 'one', 1, 3, 6, '20 x 25 cm (8 x 10 in)', 'Acrylic on stretched canvas, signed on the back', 'Keep out of direct sun', 'Summer on a pink table. Made for a kitchen wall.', '', '', 1, 0, 1),
  ('blue-shutters', 'Blue shutters', 'painting', 1800, 'one', 0, 3, 10, '20 x 25 cm (8 x 10 in)', 'Acrylic on stretched canvas, signed on the back', 'Keep out of direct sun', 'A closed window and a bougainvillea that does not care.', '', '', 1, 0, 1);

INSERT INTO product_images (product_id, src)
SELECT id, '/samples/' || CASE slug
  WHEN 'tulips-that-stay' THEN 'tulips' WHEN 'bunny-in-stripes' THEN 'bunny' WHEN 'granny-square-tote' THEN 'tote'
  WHEN 'mushroom-key-friend' THEN 'mushroom' WHEN 'daisy-coasters' THEN 'daisies' WHEN 'little-yellow-chick' THEN 'chick'
  WHEN 'evening-at-the-lake' THEN 'lake' WHEN 'marigold-field' THEN 'marigolds' WHEN 'two-mangoes' THEN 'mangoes' ELSE 'window' END || '.webp'
FROM products WHERE sample = 1;

INSERT INTO product_occasions (product_id, occasion_id)
SELECT p.id, o.id FROM products p JOIN occasions o ON
  (o.slug = 'birthday' AND p.slug IN ('tulips-that-stay', 'bunny-in-stripes', 'mushroom-key-friend', 'little-yellow-chick', 'granny-square-tote'))
  OR (o.slug = 'for-her' AND p.slug IN ('tulips-that-stay', 'granny-square-tote', 'marigold-field', 'daisy-coasters'))
  OR (o.slug = 'new-home' AND p.slug IN ('daisy-coasters', 'evening-at-the-lake', 'two-mangoes', 'blue-shutters'))
  OR (o.slug = 'new-baby' AND p.slug IN ('bunny-in-stripes', 'little-yellow-chick'))
WHERE p.sample = 1;

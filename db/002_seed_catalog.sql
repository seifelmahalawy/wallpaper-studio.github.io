-- Seeds the six sample catalog records as drafts. They cannot be purchased until
-- a real pack ZIP is uploaded, PayPal pricing is configured, and the product is published.

INSERT INTO products (slug, title, description, status, license_code)
VALUES
  ('sunroom', 'Sunroom Studies', 'A small collection of soft horizons, long shadows, and late-afternoon color.', 'draft', 'personal'),
  ('blue-hour', 'Blue Hour', 'Deep blue forms and a little electric light for screens that stay up late.', 'draft', 'personal'),
  ('soft-focus', 'Soft Focus', 'Calm, tactile shapes designed to give your icons a little breathing room.', 'draft', 'personal'),
  ('night-garden', 'Night Garden', 'Sculptural leaves, quiet greens, and a dark background that lets them glow.', 'draft', 'personal'),
  ('signal', 'Signal / 01', 'A crisp set of grids and glowing lines inspired by the city after rain.', 'draft', 'personal'),
  ('paper-sky', 'Paper Sky', 'A restrained set of layered paper forms in stone, ink, and pale blue.', 'draft', 'personal')
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title,
      description = EXCLUDED.description,
      updated_at = now();

INSERT INTO prices (product_id, provider, currency, amount_minor)
SELECT p.id, 'paypal', 'USD', v.amount_minor
FROM (VALUES
  ('sunroom', 900),
  ('blue-hour', 1100),
  ('soft-focus', 800),
  ('night-garden', 1200),
  ('signal', 1000),
  ('paper-sky', 800)
) AS v(slug, amount_minor)
JOIN products p ON p.slug = v.slug
WHERE NOT EXISTS (
  SELECT 1 FROM prices existing
  WHERE existing.product_id = p.id AND existing.provider = 'paypal' AND existing.active = true
);

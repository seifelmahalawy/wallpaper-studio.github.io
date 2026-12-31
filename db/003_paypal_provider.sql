-- Upgrade an existing database created with the earlier Paddle starter schema.
-- Existing Paddle order rows are retained for history; new app transactions use PayPal.

ALTER TABLE prices DROP CONSTRAINT IF EXISTS prices_provider_check;
ALTER TABLE prices ADD CONSTRAINT prices_provider_check CHECK (provider IN ('paypal', 'paddle'));
ALTER TABLE prices DROP CONSTRAINT IF EXISTS prices_provider_price_id_check;
DROP INDEX IF EXISTS prices_provider_price_id_unique;
ALTER TABLE prices DROP COLUMN IF EXISTS provider_price_id;

ALTER TABLE checkout_sessions DROP CONSTRAINT IF EXISTS checkout_sessions_provider_check;
ALTER TABLE checkout_sessions DROP CONSTRAINT IF EXISTS checkout_sessions_check;
ALTER TABLE checkout_sessions ADD CONSTRAINT checkout_sessions_provider_check
  CHECK (provider IN ('paypal', 'paddle'));
ALTER TABLE checkout_sessions DROP CONSTRAINT IF EXISTS checkout_sessions_check1;
ALTER TABLE checkout_sessions ADD CONSTRAINT checkout_sessions_provider_transaction_id_check
  CHECK (provider_transaction_id IS NULL OR length(provider_transaction_id) BETWEEN 8 AND 128);

ALTER TABLE checkout_session_items DROP COLUMN IF EXISTS provider_price_id_snapshot;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_provider_check;
ALTER TABLE orders ADD CONSTRAINT orders_provider_check CHECK (provider IN ('paypal', 'paddle'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS provider_order_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS orders_provider_order_id_unique
  ON orders (provider_order_id) WHERE provider_order_id IS NOT NULL;

ALTER TABLE payment_events DROP CONSTRAINT IF EXISTS payment_events_provider_check;
ALTER TABLE payment_events ADD CONSTRAINT payment_events_provider_check
  CHECK (provider IN ('paypal', 'paddle'));

ALTER TABLE checkout_sessions ALTER COLUMN provider SET DEFAULT 'paypal';
ALTER TABLE orders ALTER COLUMN provider SET DEFAULT 'paypal';

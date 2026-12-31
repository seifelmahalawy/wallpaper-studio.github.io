-- Apply this schema to a new PostgreSQL database before using the checkout API.
-- Keep this migration under version control and never commit production credentials.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  license_code TEXT NOT NULL DEFAULT 'personal',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE prices (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL CHECK (provider IN ('paddle')),
  provider_price_id TEXT,
  currency CHAR(3) NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (provider_price_id IS NULL OR provider_price_id ~ '^pri_[a-z0-9]+$')
);

CREATE UNIQUE INDEX prices_provider_price_id_unique
  ON prices (provider, provider_price_id)
  WHERE provider_price_id IS NOT NULL;

CREATE UNIQUE INDEX prices_one_active_per_product_provider
  ON prices (product_id, provider)
  WHERE active = true;

CREATE TABLE product_files (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  ready BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (object_key !~ '(^/|\.\./)')
);

CREATE UNIQUE INDEX product_files_one_active_file
  ON product_files (product_id)
  WHERE active = true;

CREATE TABLE checkout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'paddle' CHECK (provider = 'paddle'),
  provider_transaction_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'creating'
    CHECK (status IN ('creating', 'pending', 'completed', 'failed', 'expired')),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '2 hours'),
  CHECK (provider_transaction_id IS NULL OR provider_transaction_id ~ '^txn_[a-z0-9]+$')
);

CREATE TABLE checkout_session_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  checkout_session_id UUID NOT NULL REFERENCES checkout_sessions(id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_title_snapshot TEXT NOT NULL,
  license_snapshot TEXT NOT NULL,
  object_key_snapshot TEXT NOT NULL,
  file_name_snapshot TEXT NOT NULL,
  provider_price_id_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  unit_amount_minor BIGINT NOT NULL CHECK (unit_amount_minor > 0),
  currency CHAR(3) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (checkout_session_id, product_id)
);

CREATE TABLE orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  checkout_session_id UUID NOT NULL UNIQUE REFERENCES checkout_sessions(id) ON DELETE RESTRICT,
  customer_email TEXT,
  provider TEXT NOT NULL DEFAULT 'paddle' CHECK (provider = 'paddle'),
  provider_transaction_id TEXT NOT NULL UNIQUE,
  provider_customer_id TEXT,
  currency CHAR(3) NOT NULL,
  subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
  discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_minor BIGINT NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
  status TEXT NOT NULL DEFAULT 'paid'
    CHECK (status IN ('paid', 'refunded', 'disputed', 'cancelled')),
  receipt_email_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (discount_minor <= subtotal_minor),
  CHECK (total_minor = subtotal_minor - discount_minor + tax_minor)
);

CREATE INDEX orders_customer_email_created_at
  ON orders (lower(customer_email), created_at DESC)
  WHERE customer_email IS NOT NULL;

CREATE TABLE order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_slug_snapshot TEXT NOT NULL,
  product_title_snapshot TEXT NOT NULL,
  license_snapshot TEXT NOT NULL,
  object_key_snapshot TEXT NOT NULL,
  file_name_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  unit_amount_minor BIGINT NOT NULL CHECK (unit_amount_minor >= 0),
  currency CHAR(3) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id)
);

CREATE INDEX order_items_order_id ON order_items (order_id);

CREATE TABLE payment_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider = 'paddle'),
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_event_id)
);

CREATE TABLE download_grants (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  order_item_id BIGINT NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  max_downloads INTEGER NOT NULL DEFAULT 10 CHECK (max_downloads > 0),
  download_count INTEGER NOT NULL DEFAULT 0 CHECK (download_count >= 0),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX download_grants_active_lookup
  ON download_grants (public_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE delivery_email_jobs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX delivery_email_jobs_pending
  ON delivery_email_jobs (next_attempt_at, id)
  WHERE status IN ('pending', 'sending');

# Architecture

## Main components

| Component | Responsibility |
| --- | --- |
| Next.js storefront | Catalog, search, product detail, shared guest cart |
| Checkout API | Validates product status, price mapping, and file readiness in PostgreSQL; creates Paddle transactions from server-owned price IDs |
| Paddle Checkout | Collects customer details, card data, local payment method, currency, and applicable tax |
| Paddle webhook route | Verifies the raw-body signature, validates transaction status, records the order, and handles full refunds/chargebacks |
| PostgreSQL | Products, Paddle price IDs, checkout snapshots, orders, payment events, download grants, and retryable email jobs |
| Private S3-compatible storage | Original phone/desktop pack ZIP files; never public |
| Resend | Sends signed download links to guest customers |
| Vercel Cron | Retries delivery-email jobs from the PostgreSQL outbox |

## Purchase flow

1. The cart stores product slugs and quantity in the browser. The client does not submit a price.
2. `POST /api/checkout` validates the cart and looks up published product, active Paddle price, and ready private file rows in PostgreSQL.
3. The route snapshots item details in a checkout session and creates a Paddle transaction using the stored Paddle price IDs.
4. Paddle Checkout collects payment. The browser success screen does not grant downloads.
5. `POST /api/paddle/webhook` verifies the signature with Paddle's SDK using the original request body. It reads the completed transaction from Paddle, checks its internal checkout reference, and idempotently creates an order and download grants.
6. The route creates a delivery email job and responds. An immediate best-effort attempt and a scheduled Vercel job send the email. Resend idempotency keys protect retries from duplicate messages.
7. `/api/download/[grantId]` verifies an HMAC link and checks paid order status, expiry, revocation, and download count before redirecting to a 60-second private object URL.
8. Approved full refunds and chargebacks revoke grants. Partial refunds require a manual business decision in this version.

## Catalog readiness

`lib/products.ts` is the public presentation catalog. PostgreSQL is authoritative for purchase eligibility and provider prices. The seed leaves every database product as `draft`; the checkout API rejects it until the seller has added a real Paddle price ID and a private downloadable pack, then publishes it.

## Migrations and launch notes

- [`db/001_schema.sql`](../db/001_schema.sql) defines commerce, order, fulfillment, and webhook tables.
- [`db/002_seed_catalog.sql`](../db/002_seed_catalog.sql) adds six draft catalog records and starter USD prices.
- [`docs/production-setup.md`](production-setup.md) documents Paddle sandbox, database, private files, Resend, Vercel, and live credentials.

No customer account is required. Paddle checkout collects the email address for purchase confirmation and download fulfillment. A customer account/order portal can be added later without putting payment-card data in this database.

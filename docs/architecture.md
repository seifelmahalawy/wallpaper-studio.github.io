# Architecture

## Main components

| Component | Responsibility |
| --- | --- |
| Next.js storefront | Catalog, product detail, shared guest cart |
| Checkout API | Validates products, prices, and ready files from PostgreSQL; creates PayPal Orders v2 orders from server-owned amounts |
| PayPal JavaScript SDK | Displays PayPal checkout and returns the buyer-approved order ID to the server |
| Capture API | Captures the approved PayPal order, fetches its final state, checks the amount, and creates the order and grants |
| PayPal webhook route | Verifies PayPal's webhook signature, finalizes completed captures idempotently, and revokes grants on refunds or reversals |
| PostgreSQL | Products, prices, checkout snapshots, orders, PayPal events, download grants, and retryable email jobs |
| Private S3-compatible storage | Original phone/desktop pack ZIP files; never public |
| Resend and scheduled job | Sends download email and retries jobs from the PostgreSQL outbox |

## Purchase flow

1. The cart stores product slugs and quantity in the browser. The client does not submit a price.
2. `POST /api/checkout` validates the cart and looks up published products, active PayPal prices, and ready private files.
3. The route snapshots item details in PostgreSQL and creates a PayPal order with the store's configured USD amounts and an internal checkout reference.
4. The buyer approves the order in PayPal Checkout. Browser approval alone does not grant downloads.
5. `POST /api/paypal/capture` captures the order server-side, retrieves the completed order from PayPal, checks the order ID, amount, currency, and buyer email, then records the order and grants in a database transaction.
6. The verified PayPal webhook route repeats the completed-capture check as an idempotent fallback. Refund and reversal events mark the order refunded and revoke its grants.
7. A delivery job emails signed links. The immediate attempt runs after the HTTP response; the scheduled job retries failures.
8. `/api/download/[grantId]` verifies an HMAC link and checks paid order state, expiry, revocation, and download count before redirecting to a 60-second private object URL.

## Catalog readiness

`lib/products.ts` is the public presentation catalog. PostgreSQL is authoritative for purchase eligibility and amounts. The seed leaves each database product as `draft`; the checkout API rejects it until the seller has added a real price and private downloadable pack, then publishes it. Keep the public catalog price in sync with the database price.

## Migrations and launch notes

- [`db/001_schema.sql`](../db/001_schema.sql) defines commerce, order, fulfillment, and webhook tables.
- [`db/002_seed_catalog.sql`](../db/002_seed_catalog.sql) adds six draft catalog records with starter USD amounts.
- [`db/003_paypal_provider.sql`](../db/003_paypal_provider.sql) upgrades the earlier Paddle starter database while retaining its records.
- [`docs/production-setup.md`](production-setup.md) covers PayPal sandbox/live credentials, database, private files, Resend, Vercel, and Banque Misr verification.

No customer account is required. PayPal checkout returns the payer email for purchase confirmation and download fulfillment. No card data is stored in this database.

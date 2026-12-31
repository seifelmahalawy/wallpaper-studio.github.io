# Architecture plan

## Principles

- Keep the storefront, catalog, checkout, orders, and file delivery as separate modules.
- Treat the payment provider as an adapter so the business is not locked to one API.
- Keep original artwork in private object storage and serve optimized previews through a CDN.
- Grant a download only after a verified server-side payment event.
- Store prices as integer minor units with an explicit currency; do not use floating-point money.

## Proposed components

| Component | Responsibility |
| --- | --- |
| Web app | Catalog, search/filter, product pages, cart, account/order access, admin UI |
| Application API | Catalog queries, checkout creation, order state, download authorization, admin actions |
| PostgreSQL | Products, variants, prices, orders, payment events, download grants, promotions |
| Object storage | Private original files and public optimized preview assets |
| Payment adapter | Provider checkout session, signed webhook verification, refunds, payment status mapping |
| Email service | Receipts, download instructions, support and account messages |
| CDN | Fast delivery of public previews and static assets |

## Main data records

- `Product`: slug, title, description, status, collection, preview assets.
- `ProductVariant`: device target, resolution, file format, private object key.
- `Price`: product or pack, amount in minor units, currency, active window.
- `Order`: customer email, currency, totals, state, timestamps.
- `OrderItem`: product/variant snapshot, unit price, license snapshot.
- `PaymentEvent`: provider event ID, type, verified state, processed timestamp, payload hash.
- `DownloadGrant`: order item, expiry, download count, revoked timestamp.
- `Promotion`: code, discount, eligibility window, usage limits.

The first PostgreSQL DDL is in [`db/001_schema.sql`](../db/001_schema.sql). The UI still reads its sample catalog from `lib/products.ts`; the next backend step is parameterized database access plus versioned migrations.

## Payment and delivery sequence

1. The server validates the cart against active catalog prices.
2. The payment adapter creates a hosted checkout session with an internal order reference.
3. The provider sends a webhook; the server verifies its signature and processes the event idempotently.
4. A successful verified event marks the order paid and creates download grants.
5. A download request checks the grant and issues a short-lived signed URL to private object storage.
6. Repeated webhook events, expired grants, refunds, and disputes are handled explicitly.

## Deployment shape

- GitHub repository with protected default branch and pull-request checks.
- Separate development, preview, and production configuration.
- Managed PostgreSQL, private object storage, CDN, and a host compatible with the selected framework.
- Database migrations committed with the application.
- Backups and restore steps documented before accepting live purchases.

## Provider selection gate

Before selecting a payment provider, confirm in its current official documentation and with the provider where needed:

- It accepts a seller whose legal business and payout account are in Egypt.
- It supports the intended digital wallpaper products and global buyer locations.
- It supports the desired currencies and payment methods.
- It explains who handles indirect tax, refunds, chargebacks, and customer support.
- It supports signed webhooks, idempotent event processing, and downloadable digital fulfillment.

Do not configure live payments until account eligibility and payout details are confirmed.

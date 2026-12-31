# Security and launch gates

## Implemented in this repository

- Checkout accepts product slugs only. Amounts and downloadable files come from PostgreSQL; only published products with active prices and ready private files can proceed.
- Checkout requests enforce item, quantity, slug, duplicate-item, origin, and body-size checks. The client never submits a price.
- The server creates and captures PayPal orders. It validates the PayPal order ID, paid amount, currency, checkout reference, and payer email before recording the order or creating downloads.
- PayPal webhook signatures are verified with PayPal's signature verification API. Event IDs, orders, grants, and delivery jobs are idempotent in PostgreSQL.
- Download links use HMAC signatures and are checked against paid order state, expiry, revocation, and a database download limit. The object bucket stays private; redirects expire quickly.
- Delivery email jobs are stored in PostgreSQL and retried by a Vercel route protected by `CRON_SECRET`. REST secrets remain server-side.
- Common browser security headers are set in `next.config.ts`.

## Required before accepting live payments

- Complete PayPal Business account verification and confirm it can receive Goods and Services payments.
- Confirm Banque Misr can be linked and used for withdrawals in the actual PayPal account. PayPal's public Egypt documentation describes eligible local-bank withdrawals but does not list Banque Misr by name.
- Replace sample SVG previews and draft products with original or properly licensed artwork, final phone/desktop ZIP files, and the license terms included in each pack.
- Add real seller identity, support email, privacy notice, terms, and refund policy.
- Configure production database backups, PayPal Live credentials and webhook, private storage, Resend, and Vercel variables. Keep secrets out of GitHub and browser-visible environment values.
- Configure request rate limiting at the hosting edge for checkout and download endpoints. The app validates these requests but does not include a distributed rate limiter.
- Add production monitoring and alerting for webhook failures, failed delivery jobs, database availability, and storage access.
- Review and tune a Content Security Policy for Next.js and PayPal SDK origins before enabling it; a restrictive policy can break checkout if required PayPal assets are not allowed.
- Run a dependency and deployment review before launch. This repository has not been independently audited.

## Operational notes

- Browser approval is not enough to grant downloads. The server captures the order and checks its final PayPal state.
- Refund and reversal events revoke grants. Dispute events are logged for review in PayPal Resolution Center; the app does not automate dispute evidence or outcomes.
- Customer email is stored for order fulfillment. The privacy notice needs to explain the actual data use and retention.
- The email contains signed links that last seven days. A replacement-link admin workflow is not included; issuing one currently requires a controlled database operation and fresh email job.

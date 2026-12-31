# Security and launch gates

## Implemented in this repository

- Checkout accepts product slugs only. Prices and downloadable files come from PostgreSQL, and only published products with an active Paddle price and ready private file can proceed.
- Checkout requests have strict item count, quantity, slug, duplicate-item, origin, and body-size checks. The API does not accept a client-supplied amount.
- Paddle webhook signatures are verified against the unmodified request body. Completed orders are looked up from Paddle and tied to a server-created checkout session.
- Payment event IDs, orders, order items, grants, and delivery jobs use unique database constraints so provider retries do not duplicate fulfillment records.
- Download links use HMAC signatures and are checked against paid order state, expiry, revocation, and a database download limit. The object bucket stays private and redirect URLs expire quickly.
- Delivery email jobs are stored in PostgreSQL and retried by a Vercel Cron route protected by `CRON_SECRET`. Secrets are read only on the server.
- Common browser security headers are set in `next.config.ts`.

## Required before accepting live payments

- Complete Paddle seller and website review. Add only original or properly licensed artwork and complete product licenses.
- Add a real support email, seller identity, privacy notice, terms/license, and refund policy. The current brand and product descriptions are working-title content.
- Configure production database, backups, Paddle live credentials and webhook, private storage, Resend, and Vercel environment variables. Keep secrets out of GitHub and browser-visible variables.
- Replace the sample SVG previews and draft catalog rows with final artwork and real phone/desktop ZIP files. Publish only products whose real assets and prices have been checked.
- Add production monitoring and alerting for webhook failures, failed delivery jobs, database availability, and storage access. Set an explicit procedure for support and partial refunds.
- Configure request rate limiting at the hosting edge for checkout and download endpoints. The app validates these requests but does not include a distributed rate limiter.
- Use a Vercel plan or external scheduler that can call the delivery-job route every five minutes. Vercel Hobby only supports one run per day, which is too slow for normal fulfillment retries.
- Review and tune a Content Security Policy for the deployed Next.js and Paddle Checkout origins before enabling it; a restrictive policy can break the payment SDK if actual Paddle assets are not allowed.
- Run a dependency and deployment review before launch. This repository has not been independently audited.

## Operational notes

- A browser checkout success event is only UI feedback. Only a verified server webhook records paid status and creates downloads.
- Full approved refunds and chargebacks revoke grants. Partial refunds require a manual decision in this version.
- Customer email is stored for order fulfillment. The store needs a privacy notice that accurately explains its data and retention practices.
- The email contains signed links that last seven days. Support can issue a replacement through a future admin workflow; currently this requires a controlled database operation and fresh email job.

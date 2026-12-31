# Security baseline

This is a small digital store, but checkout, account access, admin tools, and private artwork need production-grade controls.

## Trust boundaries

- Browser to application API.
- Application API to payment provider.
- Payment provider webhook to application API.
- Application API to database and private object storage.
- Admin user to catalog and order management.

## Required controls before launch

- Validate all input on the server; do not trust prices, totals, product status, or roles sent by the browser.
- Verify webhook signatures using the raw request body and provider signing secret.
- Make webhook processing idempotent using the provider event ID and database constraints.
- Require strong authentication and MFA for admin access; apply least privilege and log sensitive admin actions.
- Keep full-resolution assets private; authorize each download and use short-lived signed URLs.
- Apply rate limits to login, checkout, coupon redemption, and download endpoints.
- Use CSRF defenses for cookie-authenticated state changes, secure cookie settings, and restrictive CORS.
- Encode output and use parameterized database queries; apply content security policy and security headers.
- Store secrets in the deployment secret manager; rotate exposed credentials and never commit `.env` files.
- Minimize personal data, define retention periods, and avoid storing payment card data.
- Monitor payment, webhook, admin, and download failures; alert on unusual spikes.
- Run dependency and secret scanning in CI and review changes before production deployment.

## Abuse and business logic cases to test

- Editing a client-side price or changing a product ID during checkout.
- Replaying the same payment webhook or forging a payment-success redirect.
- Guessing order IDs or reusing another customer's download URL.
- Coupon reuse, expired coupons, currency mismatch, and negative or zero totals.
- Download-link sharing, repeated retries, and attempts to fetch original files directly.
- Admin privilege escalation, unsafe file upload, and stored cross-site scripting in product content.
- Refund or dispute arriving after a download grant has been issued.

## Launch gate

Do not enable live checkout until payment confirmation, refund/dispute state changes, admin MFA, protected downloads, backups, and monitoring are implemented and reviewed.

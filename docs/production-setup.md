# PayPal and production setup

This project has a guest cart, server-created PayPal orders, server-side capture, verified PayPal webhooks, PostgreSQL order records, private file downloads, and a retryable delivery-email queue. It is deliberately fail-closed: a product cannot be purchased until its price, private pack file, and published status are set in PostgreSQL.

## 1. Prepare the PayPal account

Use a PayPal Business account that owns or is associated with `paypal.me/Seif337`. PayPal documents Egypt as supported for REST API payments with a Business account. PayPal.Me can receive Goods and Services payments on a Business account, but this store uses Checkout Orders API to connect each payment to the cart and automate fulfillment.

1. Sign in to the [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/) with the store's PayPal account.
2. Create a REST app in Sandbox. Copy its client ID and secret.
3. Create a webhook for `https://YOUR_DOMAIN/api/paypal/webhook` and subscribe to:
   - `PAYMENT.CAPTURE.COMPLETED`
   - `PAYMENT.CAPTURE.REFUNDED`
   - `PAYMENT.CAPTURE.REVERSED`
   - `CUSTOMER.DISPUTE.CREATED`
   - `CUSTOMER.DISPUTE.RESOLVED`
4. Copy the webhook ID. Use separate Sandbox and Live apps, credentials, and webhook IDs.
5. Confirm the Business account can withdraw to Banque Misr. PayPal Egypt describes local-bank transfers but its public help page does not name Banque Misr. Check that exact bank inside the real PayPal Wallet or with PayPal support; do not infer eligibility from general Egypt support.

The PayPal.Me URL is not required in checkout code. The Orders API credentials must belong to the account where the payment should arrive. Never send the REST app secret in chat or commit it to GitHub.

## 2. Set up PostgreSQL

For a new managed PostgreSQL database, run:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/002_seed_catalog.sql
```

If you already applied the earlier Paddle starter schema, run `db/003_paypal_provider.sql` first, then run `db/002_seed_catalog.sql`. Existing Paddle records remain available for history; new app purchases use PayPal.

The seed creates six products as drafts. Update the PayPal price amount and the presentation price in `lib/products.ts` to the same USD amount. Then add the private file row and publish the product. Example for `sunroom`:

```sql
UPDATE prices pr
SET amount_minor = 900
FROM products p
WHERE pr.product_id = p.id AND pr.provider = 'paypal' AND p.slug = 'sunroom';

INSERT INTO product_files (product_id, object_key, file_name, ready)
SELECT id, 'packs/sunroom-v1.zip', 'Sunroom-Studies.zip', true
FROM products WHERE slug = 'sunroom';

UPDATE products SET status = 'published', updated_at = now()
WHERE slug = 'sunroom';
```

Repeat with the final price, object key, filename, and pack contents for each product. Keep `status='draft'` until the art, files, price, and license are ready.

## 3. Set up private downloads

Create a private S3-compatible bucket, such as Cloudflare R2. Do not enable public bucket access. Build one ZIP per pack with phone and desktop wallpapers plus the relevant license text. Upload each ZIP using the same object key entered in `product_files`.

The application checks the paid order, HMAC-protected link, expiry, revocation state, and download count before it redirects to a 60-second signed object URL. Download links expire after seven days and allow up to ten downloads.

## 4. Set up email delivery

Verify a sending domain with Resend and create a sending-only API key. Set `STORE_FROM_EMAIL` to an address on that verified domain. The payment handler writes a delivery job to PostgreSQL; the app tries it immediately after responding and a scheduled job retries failures.

## 5. Configure Vercel

Import `seifelmahalawy/wallpaper-studio.github.io` into Vercel. Keep PayPal in sandbox mode for personal demos, including deployments from `main`. Configure each environment separately.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Managed PostgreSQL pooled connection string |
| `PAYPAL_ENVIRONMENT` | `sandbox` first; `live` only when ready |
| `PAYPAL_CLIENT_ID` | PayPal REST app client ID for that environment |
| `PAYPAL_CLIENT_SECRET` | Server-only REST app secret for that environment |
| `PAYPAL_WEBHOOK_ID` | Webhook ID created for the deployed URL and environment |
| `PAYPAL_MERCHANT_ID` | Optional expected merchant ID for account cross-checks |
| `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | Same environment's public client ID |
| `NEXT_PUBLIC_SITE_URL` | Canonical HTTPS store URL with no trailing slash |
| `S3_ENDPOINT_URL`, `S3_REGION`, `S3_BUCKET` | Private object-storage configuration |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Private object-storage credentials |
| `DOWNLOAD_SIGNING_SECRET` | New random secret of at least 32 characters |
| `RESEND_API_KEY` | Resend sending-only API key |
| `STORE_FROM_EMAIL` | Sender on the domain verified with Resend |
| `CRON_SECRET` | New random header-safe secret, at least 16 characters |

Keep all secrets server-side. Only the PayPal client ID and public site URL use the `NEXT_PUBLIC_` prefix. After changing environment values, redeploy.

### Download email retries

Both PayPal confirmation routes prioritize the newly paid order for an immediate email attempt. In production, `vercel.json` also schedules `GET /api/jobs/deliver-orders` once daily with `0 0 * * *`. On Hobby it can run any time during the 00:00 UTC hour. A failed email can wait until the next day's run or longer if there is a backlog. Each run handles up to 20 due jobs.

Set `CRON_SECRET` in Vercel's Production environment and redeploy. Vercel sends it as a bearer token. The route returns 401 if the secret is missing or incorrect. Check the job in the project's Cron Jobs settings after deployment.

Vercel limits Hobby to [personal or non-commercial use](https://vercel.com/legal/terms). Before taking live payments, choose hosting that permits commercial sales. For faster recovery on a plan supporting frequent cron jobs, change the schedule to `*/5 * * * *` and redeploy.

## 6. Sandbox purchase checklist

### If PayPal opens and immediately closes

In Vercel, open the project's Logs and filter for `POST /api/checkout`. Check the response status and the reference shown in the bag. For a new test database, follow sections 2 and 3 before retrying with just Sunroom Studies.

| Signal | Check |
| --- | --- |
| 503 · C01 | The running deployment has no usable `DATABASE_URL` value. Save the pooled PostgreSQL URL under Production and redeploy. |
| 503 · C02 | A table or column is missing. Check the connected database and schema before running the appropriate setup scripts in section 2. |
| 503 · C03 | Another store-side error blocked checkout. Use the server log code to check connectivity, permissions and database constraints. |
| 409 · Unavailable packs | Each selected pack needs a published product, an active USD PayPal price and an active, ready file. Remove unavailable packs or finish configuring them. |
| 502 · Checkout preparation failed | Verify the PayPal environment, matching client IDs and secret. Check the server logs for API or order storage errors. |

Payment confirmation is a separate step at `/api/paypal/capture`. If approval already happened, verify the order in PayPal before another attempt. Keep database URLs and PayPal secrets private.

### Check a purchase

- Use PayPal sandbox buyer and seller accounts; complete at least one purchase for each product.
- Confirm the server captures only the expected amount and currency, records the payer email, and creates exactly one order.
- Confirm the order email contains the right download links, and test invalid, expired, revoked, and over-limit links.
- Replay a PayPal webhook and confirm duplicate events do not duplicate orders or delivery jobs.
- Test a sandbox refund and confirm download grants are revoked.
- Replace sample preview art and descriptions with original or licensed products; add real seller identity, support contact, privacy notice, license terms, and refund policy.
- Confirm Banque Misr withdrawal eligibility and account fees in PayPal before relying on it.
- Review database backups, access controls, secret rotation, monitoring, and Vercel logs.

## 7. Switch to live payments

Only after PayPal account verification and sandbox acceptance: create a Live REST app, create the Live webhook, set the production variables to Live credentials, confirm the PayPal Business account is the intended recipient, redeploy, and make a low-value live purchase. Never reuse Sandbox credentials or webhook IDs in Production.

## Official references

- [PayPal Egypt Business account](https://www.paypal.com/eg/business/open-business-account)
- [PayPal REST API country support](https://developer.paypal.com/api/codes/country-region/)
- [PayPal Orders API](https://developer.paypal.com/api/rest/integration/orders-api/)
- [PayPal Checkout integration](https://developer.paypal.com/platforms/checkout/standard/integrate)
- [PayPal webhook signature verification](https://developer.paypal.com/api/rest/webhooks/)
- [PayPal Egypt bank withdrawals](https://securepayments.paypal.com/eg/cshelp/article/how-do-i-withdraw-money-to-my-bank-account-help394?locale.x=en_EG)
- [Vercel Cron job authentication](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)

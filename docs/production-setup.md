# Payments and production setup

This project has a guest cart, server-created Paddle transactions, signed payment webhooks, PostgreSQL order records, private file-download links, and a retryable delivery-email queue. It is deliberately fail-closed: a product cannot be purchased until its Paddle price, private pack file, and published status are all set in PostgreSQL.

## 1. Set up Paddle in sandbox

Apply for a Paddle seller account and complete its business verification. Egypt is not listed in Paddle's current unsupported-seller list, but Paddle reviews stores and can request more information. Wallpaper packs fit Paddle's documented **Digital Goods** category, which includes digital artwork, posters, and graphics. The store cannot use live payments until Paddle approves the merchant account and website.

1. Create a Paddle sandbox account and add each real wallpaper pack as a one-time product with a USD base price.
2. Request/assign the Digital Goods taxable category if Paddle requires it for the store.
3. Copy the price ID (`pri_...`) for each product.
4. Add the Vercel domain to Paddle's approved websites and set its default payment page if Paddle asks for one.
5. Create a webhook destination at `https://YOUR_DOMAIN/api/paddle/webhook` for `transaction.completed`, `adjustment.created`, and `adjustment.updated`. Save the destination's signing secret.

Paddle can localize checkout prices and calculates/remits indirect taxes as Merchant of Record. The current catalog page shows the USD base price; Paddle displays the final localized checkout price and tax.

## 2. Set up PostgreSQL

Create a managed PostgreSQL database, such as Neon, and use a pooled connection string for Vercel. Run these files in order using the provider's SQL console or `psql`:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/002_seed_catalog.sql
```

The seed creates all six catalog records as drafts. This intentionally prevents selling the placeholder artwork.

For each product, set the Paddle price ID and amount to match Paddle's USD base price, add the private ZIP file metadata, then publish the product. Example for `sunroom`:

```sql
UPDATE prices pr
SET provider_price_id = 'pri_REPLACE_WITH_PADDLE_PRICE_ID',
    amount_minor = 900
FROM products p
WHERE pr.product_id = p.id AND pr.provider = 'paddle' AND p.slug = 'sunroom';

INSERT INTO product_files (product_id, object_key, file_name, ready)
SELECT id, 'packs/sunroom-v1.zip', 'Sunroom-Studies.zip', true
FROM products WHERE slug = 'sunroom';

UPDATE products SET status = 'published', updated_at = now()
WHERE slug = 'sunroom';
```

Repeat with the correct ID, amount, object key, and ZIP filename for each pack. Keep `status='draft'` until its files, license, price, and artwork are ready.

## 3. Set up private downloads

Create a private S3-compatible bucket, such as Cloudflare R2. Do not enable public bucket access. Build one ZIP file per pack containing the phone and desktop wallpapers plus its license text. Upload each ZIP using the same object key that you entered in `product_files`.

The application checks the paid order, HMAC-protected link, expiry, revocation state, and download count before it redirects to a 60-second signed object URL. Links expire after seven days and permit up to ten downloads.

## 4. Set up email delivery

Verify a sending domain with Resend and create a sending-only API key. Set `STORE_FROM_EMAIL` to an address on that verified domain. The webhook writes a delivery job to PostgreSQL; Vercel tries it immediately after the webhook response and a scheduled job retries failures.

## 5. Configure Vercel

Import `seifelmahalawy/wallpaper-studio.github.io` into Vercel. Add these variables to **Preview** with sandbox credentials first, then add separate **Production** values when the store is approved:

| Variable | Where it comes from |
| --- | --- |
| `DATABASE_URL` | Managed PostgreSQL pooled connection string |
| `PADDLE_ENVIRONMENT` | `sandbox` during setup; `production` only after approval |
| `PADDLE_API_KEY` | Paddle API key for the same environment |
| `PADDLE_WEBHOOK_SECRET` | Signing secret for that environment's notification destination |
| `NEXT_PUBLIC_PADDLE_ENVIRONMENT` | Must match the server environment |
| `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` | Paddle client-side token for the same environment |
| `NEXT_PUBLIC_SITE_URL` | Canonical HTTPS store URL, with no trailing slash |
| `S3_ENDPOINT_URL`, `S3_REGION`, `S3_BUCKET` | Private object-storage configuration |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Private object-storage credentials |
| `DOWNLOAD_SIGNING_SECRET` | A new random secret of at least 32 characters |
| `RESEND_API_KEY` | Resend sending-only API key |
| `STORE_FROM_EMAIL` | Sender on the domain verified with Resend |
| `CRON_SECRET` | New random header-safe secret, at least 16 characters |

Keep secret variables server-side. Only the Paddle client token, Paddle environment, and public site URL use the `NEXT_PUBLIC_` prefix. After changing an environment variable, redeploy Vercel.

The included five-minute delivery retry schedule needs a Vercel plan that allows schedules that frequent. Vercel Hobby supports at most one run per day, so use Pro/Enterprise for the included schedule or replace it with an external scheduler that calls the same `CRON_SECRET`-protected route. The webhook also makes an immediate best-effort send, but the scheduled retry is what recovers later failures.

## 6. Sandbox go-live checklist

- Complete one sandbox purchase using each product; confirm the order and exact currency/tax/total are recorded.
- Confirm the customer receives one email with the right pack links.
- Download a file, then confirm an expired, invalid, over-limit, refunded, or disputed link is rejected.
- Send/replay a Paddle test webhook and confirm duplicate events do not create duplicate orders or email jobs.
- Confirm `adjustment.created` and `adjustment.updated` refund events revoke grants for full approved refunds; review partial refunds manually.
- Replace every sample preview and draft description with artwork and sales copy you own or are licensed to distribute.
- Add your real store identity, support contact, privacy notice, license terms, and refund policy before asking Paddle to review the public site.
- Review database backups, access controls, secret rotation, and Vercel logs before launch.

## 7. Switch to live payments

Only after seller and website approval: create/copy products and prices in Paddle live mode, update the product-price IDs in PostgreSQL, create a live webhook destination, set all Paddle variables to production credentials, and redeploy. Never reuse sandbox credentials or price IDs in Production.

## References

- [Paddle supported countries](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle)
- [Paddle digital product checkout and global pricing](https://developer.paddle.com/get-started/how-paddle-works/digital-products/)
- [Paddle digital goods taxable category](https://www.paddle.com/help/start/intro-to-paddle/why-do-i-need-to-select-%27taxable-categories%27-for-my-products)
- [Paddle webhook signature verification](https://developer.paddle.com/webhooks/about/signature-verification/)
- [Vercel Cron job authentication](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)

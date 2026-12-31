# Wallpaper Studio

A working-title storefront for original phone and desktop wallpaper packs.

## Store flow

- Shared guest cart persists in the browser across catalog and product pages.
- The server validates cart slugs, published products, prices, and ready private files from PostgreSQL.
- PayPal Checkout creates an order from server-owned prices. The server captures the payment and confirms it with PayPal before creating download grants.
- A verified, idempotent PayPal webhook provides a second payment signal and handles capture refunds/reversals.
- Download links are signed, expire after seven days, allow up to ten downloads, and redirect to short-lived signed URLs in private S3-compatible storage.
- After payment confirmation, the store tries to email that order's download links immediately through Resend. A protected daily job retries queued emails.

## Important setup state

The six sample products are seeded as drafts. Checkout refuses a product until its price, private ZIP file, and published status are configured. Replace the sample previews, descriptions, license text, and starter prices with the exact art and files you intend to sell. No payment credentials are committed to this repository.

The integration uses PayPal Checkout API credentials from a REST app created under the same PayPal account as `paypal.me/Seif337`. The PayPal.Me link itself is not used to confirm orders automatically.

## Stack

- Next.js App Router and TypeScript
- PostgreSQL via `postgres`
- PayPal Checkout Orders v2 API and PayPal JavaScript SDK
- Private S3-compatible storage for original downloads
- Resend for transactional download email
- Vercel or another Node.js-capable Next.js host

## Local development

Requirements: Node.js 20.9 or later and npm.

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. For working checkout, set PayPal sandbox credentials and configure the database records in [production setup](docs/production-setup.md). Without them, products remain non-purchasable.

## Database

For a new database, run migrations in order:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/002_seed_catalog.sql
```

If you already applied the earlier Paddle starter schema, run `db/003_paypal_provider.sql`, then run the seed file. Existing Paddle rows stay available for history; new checkouts use PayPal.

## Deploy

The daily retry schedule fits Vercel Hobby's cron limit for personal demos. For a commercial store, use a host or plan that allows sales and configure frequent retries. See [Vercel's Hobby terms](https://vercel.com/legal/terms).

Import `seifelmahalawy/wallpaper-studio.github.io` into Vercel and follow the [PayPal and production setup guide](docs/production-setup.md). Start with PayPal sandbox credentials and a Preview deployment. Switch to live credentials only after your PayPal account is verified, Banque Misr withdrawal is confirmed in your account, and the real catalog is ready.

## Project notes

- [Product brief](docs/product-brief.md)
- [Architecture](docs/architecture.md)
- [Security and launch gates](docs/security.md)
- [Commercial readiness](docs/commercial-readiness.md)
- [Roadmap](docs/roadmap.md)
- [PayPal and production setup](docs/production-setup.md)

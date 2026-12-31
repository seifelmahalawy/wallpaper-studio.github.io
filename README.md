# Wallpaper Studio

A working-title storefront for original phone and desktop wallpaper packs.

## Store flow

- Shared guest cart persists in the browser and works across catalog and product pages.
- The server validates every cart item against published PostgreSQL products, active Paddle prices, and ready private pack files.
- Paddle Checkout collects customer and payment details. The application never stores card data.
- A verified, idempotent Paddle webhook records completed purchases and creates download grants.
- Download links are signed, expire after seven days, allow up to ten downloads, and redirect to short-lived signed URLs in private S3-compatible storage.
- A PostgreSQL-backed email job sends download links through Resend and retries failures from a Vercel Cron Job.
- Paddle handles localized checkout pricing and indirect tax as Merchant of Record.

## Important setup state

The six sample products are seeded as drafts. Checkout refuses a product until its real Paddle price ID, private ZIP file, and published status are configured. The SVG previews and listed prices are starter content; replace them with the exact art, files, license, and prices you intend to sell. No provider credentials are committed to this repository.

## Stack

- Next.js App Router and TypeScript
- PostgreSQL via `postgres`
- Paddle Billing for checkout, tax handling, signed webhooks, and payment records
- Private S3-compatible storage for original downloads
- Resend for transactional download email
- Vercel for the Next.js app and scheduled retry job

## Local development

Requirements: Node.js 20.9 or later and npm.

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. For a working checkout, configure sandbox credentials and the PostgreSQL records described in [production setup](docs/production-setup.md). Without them, products remain non-purchasable.

## Database

Use a managed PostgreSQL database. Run migrations in order:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/002_seed_catalog.sql
```

## Deploy

Import `seifelmahalawy/wallpaper-studio.github.io` into Vercel and follow the [payment and production setup guide](docs/production-setup.md). Start with Paddle sandbox credentials and a Vercel Preview deployment. Switch to live Paddle credentials only after Paddle approves the seller account and the real catalog.

## Project notes

- [Product brief](docs/product-brief.md)
- [Architecture](docs/architecture.md)
- [Security and launch gates](docs/security.md)
- [Commercial readiness](docs/commercial-readiness.md)
- [Roadmap](docs/roadmap.md)
- [Payments and production setup](docs/production-setup.md)

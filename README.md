# Wallpaper Studio

The working-title storefront for original digital wallpaper packs. The first catalog direction is **phone + desktop**, with clear pack pricing and a secure purchase-to-download flow planned for the next phases.

## Current app

- Responsive home and catalog experience with search and device filters.
- Product pages for the sample packs.
- Add-to-bag prototype with a clear notice that payment is not connected yet.
- Original SVG sample artwork in `public/art/` so the UI does not depend on remote image hosts.
- Initial PostgreSQL schema in `db/001_schema.sql` for products, variants, prices, orders, payment events, and download grants.
- Product, security, architecture, commercial-readiness, and launch notes in `docs/`.

The artwork and prices are prototype content. Replace them with art you own or have written distribution rights for before accepting orders.

## Source bundle

The complete project tree is also available as [`wallpaper-store-starter.zip`](https://github.com/seifelmahalawy/wallpaper-studio.github.io/blob/main/wallpaper-store-starter.zip). The archive preserves the app and documentation folders.

## Run locally

Requirements: Node.js 20.9 or later and npm.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

```bash
npm run build
npm start
```

## Stack

- Next.js 16 App Router
- TypeScript
- PostgreSQL schema started; runtime data access and migrations are the next backend step
- Payment integration intentionally not connected in this prototype

## Project notes

- [Product brief](docs/product-brief.md)
- [Architecture plan](docs/architecture.md)
- [Security baseline](docs/security.md)
- [Commercial readiness](docs/commercial-readiness.md)
- [Launch roadmap](docs/roadmap.md)

## Security and business rules

- Only sell artwork the store owns or has a written license to distribute.
- Never store card numbers or payment secrets in the app.
- Keep original full-resolution files private; publish separate preview images.
- Verify payment events on the server before granting access to downloads.
- Keep secrets in environment variables and out of Git.

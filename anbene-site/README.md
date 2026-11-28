# ANBENE

**Considered finds. Everyday good.**

Responsive commerce storefront built with Next.js App Router, React, TypeScript and Supabase foundations.

## Local setup
```bash
npm install
cp .env.example .env.local
npm run dev
```
Open `http://localhost:3000`.

## Brand system
- Primary 60%: White `#FFFFFF`
- Secondary 30%: Ink Black `#171717`
- Accent 10%: ANBENE Orange `#FF5A00`
- Guidelines: [brand-guidelines.md](brand-guidelines.md)
- Design tokens: [DESIGN.md](DESIGN.md)
- Vector identity: `public/brand/`; PNG exports: `public/brand/raster/` and `public/icons/`.

## Supabase foundation
Create a Supabase project, copy `.env.example` to `.env.local`, set the public URL and anon key, then run `supabase/migrations/001_anbene_store.sql`.

Cart, wishlist and newsletter interactions are currently client-side demos. No payment is processed. Implement server-side order validation and verified payment webhooks before launch. Never expose a service-role key in browser code.

## Production checklist
Add authentication, database-backed catalog, storage, admin roles, secure checkout, stock reservation, payment webhooks, email, shipping/returns policies, accessibility checks, monitoring and trademark clearance.

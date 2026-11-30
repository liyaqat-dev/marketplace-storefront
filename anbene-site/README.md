# ANBENE

**Considered finds. Everyday good.**

ANBENE is a mobile-first, app-style storefront built with Next.js App Router, React, TypeScript and Appwrite Cloud.

## Current architecture

- **Frontend:** Next.js 16, React 19, TypeScript and Motion.
- **Backend:** Appwrite Cloud for admin authentication, product catalogue, categories and product image storage.
- **Public catalogue:** the `storefront_products` table is the customer-facing read model. The private `products` table is for authorized store owners.
- **Inventory:** admin stock edits are mirrored to the public catalogue. The storefront listens for Realtime updates and periodically refreshes as a fallback.
- **Bag and saved items:** persisted in the current browser/device. They are not account-synced and do not reserve stock.
- **Hosting:** a static Next.js export is deployed to GitHub Pages by the repository Actions workflow.

Only public Appwrite project configuration is included in browser code. Never add an Appwrite API key, payment secret or other server credential to the frontend.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The Appwrite endpoint and project ID are configured in `lib/appwrite/client.ts`; they are public client settings, not API secrets.

## Quality checks

```bash
npm run lint
npm run build
```

The GitHub Pages workflow runs lint and a production build before deployment.

## Store operations and launch status

The storefront and owner-only product administration are connected to the live Appwrite project. Product browsing, search, product details, inventory status, the shopping bag and the device-local saved-items list are implemented.

**Customer checkout, order creation, inventory reservation, payment collection, customer sign-in, order history, notifications and shipping workflows are not active yet.** The Appwrite `orders` and `transactions` tables are prepared but currently contain no records, and no checkout/payment function is deployed. The checkout control therefore remains disabled. Do not accept real customer payments or advertise orders as enabled until a trusted server-side order flow, payment-provider verification, stock handling, customer policies and end-to-end tests are in place.

## Brand system

- Primary: White `#FFFFFF`
- Secondary: Ink Black `#171717`
- Accent: ANBENE Orange `#FF5A00`
- Design tokens: [DESIGN.md](DESIGN.md)
- Brand guidance: [brand-guidelines.md](brand-guidelines.md)
- Vector identity: `public/brand/`

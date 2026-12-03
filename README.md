# Zephyr 3D

The **Zephyr Consulting** website (zephyrconsulting.co.za), *"A gentle breeze of Wealth"*. It is built with Astro, and the hero is a real-time Three.js scene: the golden wasp from the Zephyr logo hovers over a lit pedestal while ants walk the orbit ring.

Customers can create an account, buy products by card (PayFast, including monthly and yearly subscriptions), log
support tickets, and manage everything from **My account**: orders, payments, subscriptions, ticket conversations,
invoices and statements, profile and security.

See **[PLAN.md](PLAN.md)** for the full build plan and roadmap.

## Run it

```bash
npm install
npm run dev       # http://localhost:4321  (add --host to open it on your phone over Wi-Fi)
npm run build     # static output in dist/
npm run preview
```

Copy `.env.example` to `.env` and set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Without them the site builds
from `src/data/catalog.seed.json`, and the account pages say accounts aren't switched on yet.

## Guides

| Guide | What it covers |
|---|---|
| [docs/CATALOGUE.md](docs/CATALOGUE.md) | Adding and editing products and services in Supabase (no code), auto-publish |
| [docs/ACCOUNTS.md](docs/ACCOUNTS.md) | Customer accounts: login, what needs an account, My account, staff work in the Table Editor, account deletion (POPIA) |
| [docs/PAYMENTS.md](docs/PAYMENTS.md) | PayFast card payments and subscriptions, email alerts (Resend), PDF invoices and statements, setup and go-live |

## How it fits together

| Piece | Where | Notes |
|---|---|---|
| Website | Astro, static (`src/`) | Product and service pages generated at build time from Supabase |
| Products & services | Supabase `catalog_items` | Published rows become pages; a webhook triggers a rebuild |
| Customer accounts | Supabase Auth | Email + password, Google (and other providers), password reset |
| Orders, tickets, subscriptions, payments | Supabase tables with row level security | Customers see only their own; staff work in the Table Editor |
| Server code | Supabase Edge Functions (`supabase/functions/`) | PayFast checkout and payment notifications, auto-renew cancellation, email alerts, PDF documents |
| Card payments | PayFast | Once-off and recurring; card details never touch our servers |
| Email | Resend | Staff alerts, receipts, ticket emails |

## Pages

| Route | What | Account? |
|---|---|---|
| `/` | Home: 3D hero, featured products/services | |
| `/products/`, `/products/<slug>/` | From Supabase (`kind = product`) | |
| `/services/`, `/services/<slug>/` | From Supabase (`kind = service`) | |
| `/game-studio/` | Products with category `Game` | |
| `/business-solutions/` | Business Solutions services and Business Software products | |
| `/about/`, `/support/`, `/contact/` | Static pages; Contact needs no account | |
| `/login/` | Sign in / create account (sliding panels, draggable wasp coin) | |
| `/play/echolock/` | Local ECHOLOCK build (built from the game project with `npm run build:echolock`); the Play free buttons open the external deployment configured in `src/data/apps.ts` in a new tab | |
| `/support/ticket/` | Log a support or licence ticket | Yes |
| `/account/` | Overview, support tickets, profile, security | Yes |

Nothing is sold on the website: every app takes payment inside the app. How each app is reached (download, play, open the web app, or "Coming soon") is set in `src/data/apps.ts`.

## Structure

```
supabase/
  migrations/
    20261128000000_catalog.sql                 catalog_items + RLS
    20261129000000_accounts.sql                tickets, messages, orders, subscriptions, transactions,
                                               self-service functions, account deletion
    20261130000000_payments_notifications.sql  product_plans (prices), PayFast fields, invoice numbers,
                                               email-alert triggers, daily subscription expiry
  functions/
    payfast-checkout/   payfast-itn/   subscription-cancel/   notify/   documents/
    _shared/            common, payfast, mail (Resend), pdf (pdf-lib)
  seed.sql                                     starter catalogue rows (npm run seed:sql)
docs/                   CATALOGUE.md, ACCOUNTS.md, PAYMENTS.md
src/
  lib/catalog.ts        Reads Supabase at build (fallback: data/catalog.seed.json)
  pages/                index, about, support, contact, game-studio, business-solutions, login, account,
                        support/ticket, products/[slug], services/[slug] (+ listings)
  layouts/Base.astro    <head>, SVG symbols, header/footer/dialogs, public Supabase config
  components/           Header, Footer, Overlays, HeroScene, Logo, PageHero, ItemCard, ItemDetail, ItemIcon, ContactForm
  assets/zephyr-logo.png  Official logo (optimised to WebP/JPEG at build)
  scripts/
    hero3d.js           Three.js scene (wasp, ants, pedestal, panels, bloom)
    ui.js               Nav, search, contact form, card tilt, signed-in header icon
    sb.js               Browser Supabase client, account guard, Edge Function calls, PayFast redirect
    auth.js  coin.js    Login page and its wasp coin
    account.js          My account dashboard
  data/                 site.js (static content), catalog.seed.json, icons.js
  styles/global.css     Design tokens and all styles
reference/              Original single-file prototype + mockup
```

## 3D hero notes
- Three.js loads **after first paint**, only if WebGL is available and Save-Data is off.
- The original SVG scene shows until then and stays as the fallback.
- `prefers-reduced-motion` gets a single static frame. The render loop pauses when the hero is off-screen or the tab is hidden.

## Status

Built but **not live yet**: the Supabase project still needs the three migrations and the Edge Functions deployed,
and PayFast and Resend need accounts and keys (see the guides). Legal pages, a working contact form, hosting and
launch are next; see [PLAN.md](PLAN.md).

## Security

- `vercel.json` sets the security headers (Content-Security-Policy, HSTS, frame and permission limits). Scripts are
  never inlined (`assetsInlineLimit: 0`), so the policy only allows the site's own scripts.
- `npm run test:db` applies every migration to a throwaway Postgres (PGlite) and checks the security rules: customer
  limits on tickets and replies, refused website orders, and account deletion only through the `delete-account` function.
- Customers can create at most 5 tickets and 30 ticket replies an hour (migration `20261207000000_security_hardening.sql`).

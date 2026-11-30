# To do: show each app's real logo on the website

**Asked for on 30 November 2026:** each app's page (and its product card) should show the app's **own logo**,
not the generic gradient icons. SafeSpace first.

**Status:** started, not finished. The work so far is saved on the branch **`product-logos`**
(commit `c437e65`, not merged into `main`). Pick it up from there.

---

## What's already done on the `product-logos` branch

| File | What it does |
|---|---|
| `public/images/products/safespace.webp` | SafeSpace logo (shield + heart + house on a cream tile, same as the phone app icon), 512 × 512, 7 KB. From `Desktop/safespace/safespace-logo-pack.zip` → `safespace-tile-cream-512.png` |
| `public/images/products/echolock.webp` | ECHOLOCK artwork, 500 × 500, 69 KB. From `Desktop/echolock_500x500.png` |
| `src/data/logos.ts` | List of logos by product slug (`safespace`, `echolock`). Add a line here for each new logo |
| `src/lib/catalog.ts` | Uses the logo from `logos.ts` as the product's image, so it replaces the gradient icon everywhere: home page, products page, game studio, product pages, "You might also like" |
| `src/pages/products/safespace.astro` | Shows the SafeSpace logo at the top of the description (96 px) |

The site builds, and the logo images appear in the built pages. **It hasn't been checked visually yet.**

## What's left

1. **Check it in the browser:** run `npm run dev` and look at:
   - `/` (home): product cards
   - `/products/`: all product cards
   - `/products/safespace/`: logo at the top of the description
   - `/game-studio/` and `/products/echolock/`: ECHOLOCK artwork
   - On a phone width too
   Things to watch for: the card style `.item-img` (`src/styles/global.css`, `object-fit:cover; border-radius:14px`).
   The cream SafeSpace tile on the dark gold theme may need a subtle border or shadow, and the ECHOLOCK artwork
   is a busy picture, so check it still reads well at small card size (54 px).
2. **Logos still missing.** They weren't found on the PC. The owner needs to supply them:
   - [ ] ShiftMate SA → `public/images/products/shiftmate.webp`
   - [ ] CVForge → `public/images/products/cvforge.webp`
   - [ ] DocuFlow AI → `public/images/products/docuflow.webp`
   - [ ] Fieldnotes → `public/images/products/fieldnotes.webp`

   Each one: a square image, ideally 512 × 512 PNG or WebP. Convert with sharp (already installed), for example:
   `node -e "require('sharp')('in.png').resize(512,512).webp({quality:90}).toFile('public/images/products/<slug>.webp')"`
   then add `<slug>: '/images/products/<slug>.webp',` to `src/data/logos.ts`.
3. **Optional:** use each app's own logo as the browser-tab icon on its page? Not requested, so ask first.
4. Take screenshots for the owner, then **merge `product-logos` into `main`** (PR) and delete this file.

## Notes

- Services (IT consulting and so on) keep their gradient icons. This is only for apps and games.
- A logo can also be set without code through the `image_url` column in Supabase `catalog_items`, but only
  `https://` addresses are accepted there. The `logos.ts` list wins over the database, so the official logo always shows.

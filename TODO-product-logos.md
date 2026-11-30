# To do: show each app's real logo on the website

**Asked for on 30 November 2026:** each app's page (and its product card) should show the app's **own logo**,
not the generic gradient icons. SafeSpace first.

**Status:** SafeSpace done (pull request #4, branch `safespace-logo`). The rest is not finished: the ECHOLOCK
artwork is still only on the branch **`product-logos`** (commit `c437e65`, not merged into `main`), and four
apps still need logos.

---

## SafeSpace: done (pull request #4)

The SafeSpace logo (shield + heart + house on a cream tile, same as the phone app icon) replaces the generic
icon on the home page, the Products page, "You might also like" lists and the SafeSpace page (96 px at the top
of the description). Checked in the browser on 30 November 2026: it loads everywhere and the cream tile reads
clearly on the dark theme, so it needs no border.

| File | What it does |
|---|---|
| `public/images/products/safespace.webp` | SafeSpace logo, 512 × 512, 7 KB. From `Desktop/safespace/safespace-logo-pack.zip` → `safespace-tile-cream-512.png` |
| `src/data/logos.ts` | List of logos by product slug. Add a line here for each new logo |
| `src/lib/catalog.ts` | Uses the logo from `logos.ts` as the product's image, so it replaces the gradient icon everywhere |
| `src/pages/products/safespace.astro` | Shows the SafeSpace logo at the top of the description (96 px) |

## Still only on the `product-logos` branch

| File | What it does |
|---|---|
| `public/images/products/echolock.webp` | ECHOLOCK artwork, 500 × 500, 69 KB. From `Desktop/echolock_500x500.png` |

To add it: copy the file from that branch (`git checkout product-logos -- public/images/products/echolock.webp`)
and add `echolock: '/images/products/echolock.webp',` to `src/data/logos.ts`. Everything else on that branch is
already in pull request #4.

## What's left

1. **ECHOLOCK (optional, ask the owner first):** add it as above, then check `/game-studio/`, `/products/` and
   `/products/echolock/` in the browser. The artwork is a busy picture, so check it still reads well at the small
   card size (54 px). Card style is `.item-img` in `src/styles/global.css` (`object-fit:cover; border-radius:14px`).
2. **Logos still missing.** They weren't found on the PC. The owner needs to supply them:
   - [ ] ShiftMate SA → `public/images/products/shiftmate.webp`
   - [ ] CVForge → `public/images/products/cvforge.webp`
   - [ ] DocuFlow AI → `public/images/products/docuflow.webp`
   - [ ] Fieldnotes → `public/images/products/fieldnotes.webp`

   Each one: a square image, ideally 512 × 512 PNG or WebP. Convert with sharp (already installed), for example:
   `node -e "require('sharp')('in.png').resize(512,512).webp({quality:90}).toFile('public/images/products/<slug>.webp')"`
   then add `<slug>: '/images/products/<slug>.webp',` to `src/data/logos.ts`. Check it in the browser, on a
   phone width too.
3. **Optional:** use each app's own logo as the browser-tab icon on its page? Not requested, so ask first.
4. When all logos are in, delete the `product-logos` branch and this file.

## Notes

- Services (IT consulting and so on) keep their gradient icons. This is only for apps and games.
- A logo can also be set without code through the `image_url` column in Supabase `catalog_items`, but only
  `https://` addresses are accepted there. The `logos.ts` list wins over the database, so the official logo always shows.

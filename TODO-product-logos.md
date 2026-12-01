# To do: show each app's real logo on the website

**Asked for on 30 November 2026:** each app's page (and its product card) should show the app's **own logo**,
not the generic gradient icons. SafeSpace first.

**Status:** SafeSpace done (pull request #4, branch `safespace-logo`). The rest is not finished: the ECHOLOCK
artwork is still only on the branch **`product-logos`** (commit `c437e65`, not merged into `main`), and four
apps still need logos.

---

## Also to do: apply the pending website database migrations

**Added 1 December 2026.** Do this when we next work on the website. The website's catalogue in Supabase still
says PatrolMate's "first site is free for 30 days", and the old website plans are still on. The code on `main` is
right (pull request #7); the database just hasn't had these migrations applied:

| Order | File | What it does |
|---|---|---|
| 1 | `supabase/migrations/20261203000000_safespace_app_only.sql` | Stops website orders for SafeSpace |
| 2 | `supabase/migrations/20261204000000_apps_paid_in_app.sql` | Switches off every website plan, refuses all website orders, **adds the PatrolMate catalogue row** |
| 3 | `supabase/migrations/20261205000000_patrolmate_trial_wording.sql` | Changes PatrolMate's wording to the 30-day free trial for the whole firm |

Run them **in this order**. Number 3 only updates the PatrolMate row that number 2 creates, so on its own it changes
nothing. All three are safe to run again if one was already applied.

**Which project:** the website's Supabase project is **`impigvngqvhjooegwvad`**. It is *not* the SafeSpace project
(`agbqtezxqgovuuxxvnur`). The website's `.env` only has the public browser key, which can't change the database.

### Option 1: Claude applies them with the Supabase CLI (recommended)

1. The owner runs these in the Claude Code prompt (both ask for details in the terminal):
   ```
   ! npx supabase login
   ! cd ../zephyr-3D && npx supabase link --project-ref impigvngqvhjooegwvad
   ```
   The second one asks for the website **database password** (Supabase dashboard → Project settings → Database).
2. Claude runs `npx supabase migration list` first and checks which migrations the project has recorded.
   **Don't run `supabase db push` blind:** if earlier migrations (`20261128` to `20261202`) were run by hand in the
   SQL editor, they won't be in the history and `db push` would try to run them again. If that's the case, mark them
   as already applied first with `npx supabase migration repair --status applied <version>`, then check the list again.
3. When only `20261203`, `20261204` and `20261205` are missing, run `npx supabase db push`.

### Option 2: the owner pastes the SQL into the dashboard

Supabase dashboard → project `impigvngqvhjooegwvad` → **SQL Editor**. Open each file above, paste it and click
**Run**, in the order 1, 2, 3.

### Check it worked (SQL Editor or CLI)

```sql
select price_label from public.catalog_items where kind = 'product' and slug = 'patrolmate';
-- expect: R249 per site per month · 30-day free trial
select count(*) from public.product_plans where active;
-- expect: 0
```

Then open `/products/patrolmate/` on the website and check the price line and description say "30-day free trial".

- [ ] Migrations 1–3 applied to `impigvngqvhjooegwvad`
- [ ] Checks above pass
- [ ] Ticked off in the SafeSpace launch checklist (`safe-space/launch checklist.md`: "Website database update")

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
4. When all logos are in, delete the `product-logos` branch. Delete this file only once the database
   migrations section above is done too (or move that section somewhere else first).

## Notes

- Services (IT consulting and so on) keep their gradient icons. This is only for apps and games.
- A logo can also be set without code through the `image_url` column in Supabase `catalog_items`, but only
  `https://` addresses are accepted there. The `logos.ts` list wins over the database, so the official logo always shows.

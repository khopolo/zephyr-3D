# To do: show each app's real logo on the website

**Asked for on 30 November 2026:** each app's page (and its product card) should show the app's **own logo**,
not the generic gradient icons. SafeSpace first.

**Status:** SafeSpace done (pull request #4, branch `safespace-logo`). The rest is not finished: the ECHOLOCK
artwork is still only on the branch **`product-logos`** (commit `c437e65`, not merged into `main`), and four
apps still need logos.

---

## Website database migrations (applied 1 December 2026)

**Added 1 December 2026.** The website's catalogue had said PatrolMate's "first site is free for 30 days",
and the old website plans were still on. The code on `main` was right (pull request #7). All three migrations
below were applied to the website project on 1 December 2026.
The migration history records them, the PatrolMate price label now says "30-day free trial", and no website
plans are active. The local `zephyr-3D` PatrolMate page was checked in a browser and shows the updated price and
whole-firm trial wording.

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

- [x] Migrations 1–3 applied to `impigvngqvhjooegwvad` (1 December 2026)
- [x] Database checks above pass (PatrolMate price label and zero active website plans)
- [x] Check `/products/patrolmate/` in the local `zephyr-3D` app: price and description show the whole-firm 30-day free trial (1 December 2026)

---

## Also to do: deploy PatrolMate SA (needs its Supabase and Vercel access)

**Added 1 December 2026.** The PatrolMate code is merged and CI passes on `main` of
`khopolo/patrolmate-sa` (pull requests #2 and #3, merge commit `3df32cf`). Before that `main` goes live,
someone with access to **PatrolMate's** Supabase project and its Vercel project has to do the steps below. This
is a different Supabase project from both the website (`impigvngqvhjooegwvad`) and SafeSpace. The code is in
`C:\Users\Administrator\patrolmate-sa`.

### 1. Apply the database migrations, in this order

| Order | File (in `patrolmate-sa/db/migrations/`) | What it adds |
|---|---|---|
| 1 | `20261201_owner_billing.sql` | Owner-managed per-site billing, payments table |
| 2 | `20261201_alerts.sql` | Missed-patrol alerts table, `missed_patrol` incident type |
| 3 | `20261201_firm_user_binding.sql` | Ties each dashboard user to their login (`users.auth_user_id`) |
| 4 | `20261202_control_room.sql` | Control role, activity trail, guard sessions, panic acknowledgement |
| 5 | `20261203_guard_pin_security.sql` | Guard PIN lockout columns; fixes old `27082…` phone numbers |
| 6 | `20261204_billing_pin.sql` | Billing PIN and billing access |

Same approach as the website: the owner runs `! npx supabase login` and
`! cd ../patrolmate-sa && npx supabase link --project-ref <PatrolMate project ref>`, then Claude checks
`npx supabase migration list` before applying anything. Or paste each file into PatrolMate's Supabase **SQL Editor**
in the order above.

### 2. Set the settings in Vercel (Project → Settings → Environment Variables)

| Setting | Value |
|---|---|
| `CRON_SECRET` | Random secret; Vercel Cron sends it to the scheduled jobs |
| `GUARD_TOKEN_SECRET` | At least 32 random characters (signs guard sign-ins) |
| `PIN_PEPPER` | At least 32 random characters. **Keep a copy safe and never change it after go-live**: every guard PIN and the billing PIN would stop working |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Same Twilio account as SafeSpace; sender e.g. `PatrolMate`. Without these, panic alerts go by email only |
| `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE`, `PAYFAST_SANDBOX=false` | The live Zephyr Consulting PayFast account (same as SafeSpace) |
| `NEXT_PUBLIC_DEMO_MODE` | `false` in production |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### 3. Other settings

- **Panic escalation** runs every minute (`vercel.json`): needs **Vercel Pro**, or move it to Supabase cron.
- Supabase Auth: keep **Confirm email** on.
- After deploying, open `/api/health`: it lists anything still missing.

### 4. Test on the real services (still untested)

- [ ] PayFast sandbox: subscribe, pause/activate a site, cancel; check the payment notification arrives
- [ ] Owner and supervisor sign-in, staff invite email, control-room sign-in
- [ ] Guard sign-in, POPIA consent, start shift, scan, OB entry, panic
- [ ] Panic SMS arrives on a real phone, and the 2-minute escalation re-sends it
- [ ] Owner sets the billing PIN; a supervisor given billing access can open Billing with it
- [ ] Pilot smoke test in `patrolmate-sa/PHASE-12-COMPLETE.md`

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
